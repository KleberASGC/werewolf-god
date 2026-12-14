import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { afterEach, it } from "node:test";
import { JSDOM } from "jsdom";
import { version as packageVersion, codename as releaseCodename } from "../../package.json";
import { createGame } from "../domain/game";
import { startMatch } from "../domain/match-engine";
import { getLiveSlide } from "../guide/deck";
import { createFuzzMatch, playMatch } from "../guide/headless-player";
import { createMatch } from "../domain/match-setup";
import {
  deleteGame,
  getMatch,
  listGames,
  saveGame,
  saveGameAndMatch,
} from "../infrastructure/game-repository";
import { act } from "react";

const dom = new JSDOM("<!doctype html><html><head><meta name=\"theme-color\"></head><body></body></html>", {
  url: "http://localhost/",
});
Object.defineProperties(globalThis, {
  window: { configurable: true, value: dom.window },
  document: { configurable: true, value: dom.window.document },
  navigator: { configurable: true, value: dom.window.navigator },
});
Object.defineProperty(dom.window, "matchMedia", {
  configurable: true,
  value: (query: string) => ({
    matches: query.includes("prefers-reduced-motion"),
    media: query,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
  }),
});
Object.assign(globalThis, {
  Element: dom.window.Element,
  HTMLElement: dom.window.HTMLElement,
  Node: dom.window.Node,
  Event: dom.window.Event,
  CustomEvent: dom.window.CustomEvent,
  MouseEvent: dom.window.MouseEvent,
  KeyboardEvent: dom.window.KeyboardEvent,
  MutationObserver: dom.window.MutationObserver,
  NodeFilter: dom.window.NodeFilter,
  getComputedStyle: dom.window.getComputedStyle,
  IS_REACT_ACT_ENVIRONMENT: true,
});

const { cleanup, fireEvent, render, screen, waitFor, within } = await import("@testing-library/react");
const { AppShell } = await import("../app/AppShell");
const trackedIds = new Set<string>();

function setHash(hash: string): void {
  window.history.replaceState(null, "", `/${hash}`);
  window.dispatchEvent(new dom.window.HashChangeEvent("hashchange"));
}

function makeGame(id: string) {
  trackedIds.add(id);
  const players = Array.from({ length: 5 }, (_, index) => ({
    id: `${id}-player-${index + 1}`,
    name: `Participante ${index + 1}`,
  }));
  return createGame({
    id,
    name: `Partida ${id}`,
    players,
    createdAt: "2026-01-01T00:00:00.000Z",
  });
}

afterEach(async () => {
  cleanup();
  setHash("#/");
  for (const id of trackedIds) await deleteGame(id);
  trackedIds.clear();
});

it("renders an empty Home state with links to start and browse", async () => {
  render(<AppShell development={false} />);

  assert.ok(await screen.findByText("Tudo começa com uma nova partida."));
  assert.ok(screen.getAllByRole("link", { name: "Nova partida" }).length > 0);
  assert.ok(screen.getAllByRole("link", { name: "Biblioteca" }).length > 0);
  assert.ok(screen.getByText(`v${packageVersion} · ${releaseCodename}`));
});

it("resumes a saved match in the guide at its live slide", async () => {
  const game = makeGame("screen-resume");
  const match = startMatch(createMatch({
    id: game.id,
    name: game.name,
    players: game.players,
    roleCounts: { werewolf: 1, villager: 4 },
    dayDurationMinutes: 5,
  }, () => 0.5));
  await saveGameAndMatch(game, match);
  setHash("#/biblioteca");
  render(<AppShell development={false} />);

  fireEvent.click(await screen.findByRole("link", { name: "Retomar" }));

  assert.ok(await screen.findByRole("region", { name: "Guia da partida" }, { timeout: 5000 }));
  await waitFor(() => {
    assert.ok(screen.getAllByRole("heading", { name: "A vila vai dormir" }).length > 0);
  });
});

it("resumes a prepared match in secret distribution from Home", async () => {
  const game = makeGame("screen-home-prepared");
  const match = createMatch({
    id: game.id, name: game.name, players: game.players,
    roleCounts: { werewolf: 1, villager: 4 }, dayDurationMinutes: 5,
  });
  await saveGameAndMatch(game, match);
  render(<AppShell development={false} />);
  fireEvent.click(await screen.findByRole("link", { name: "Continuar partida" }));
  assert.ok(await screen.findByRole("heading", { name: "Distribuição secreta" }));
});

it("restarts from the guide and returns to secret distribution after saving", async () => {
  const game = makeGame("screen-restart");
  const match = startMatch(createMatch({
    id: game.id, name: game.name, players: game.players,
    roleCounts: { werewolf: 1, villager: 4 }, dayDurationMinutes: 5,
  }));
  await saveGameAndMatch(game, match);
  setHash(`#/guia/${game.id}`);
  render(<AppShell development={false} />);
  fireEvent.click(await screen.findByRole("button", { name: "Abrir menu da partida" }, { timeout: 5000 }));
  fireEvent.click(screen.getByRole("button", { name: "Reiniciar partida" }));
  const dialog = await screen.findByRole("dialog", { name: "Reiniciar partida?" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Reiniciar" }));
  assert.ok(await screen.findByRole("heading", { name: "Distribuição secreta" }));
  assert.equal((await getMatch(game.id))?.phase, "prepared");
});

it("opens the selected unprepared game in the existing preparation flow", async () => {
  const game = makeGame("screen-prepare");
  await saveGame(game);
  setHash("#/biblioteca");
  render(<AppShell development={false} />);

  fireEvent.click(await screen.findByRole("link", { name: "Preparar" }));

  assert.ok(await screen.findByRole("button", {
    name: "Sortear papéis e preparar esta partida",
  }));
  assert.ok(screen.getByText(game.name));
});

it("edits and deletes an unprepared game without creating match progress", async () => {
  const game = makeGame("screen-edit-unprepared");
  await saveGame(game);
  setHash("#/biblioteca");
  render(<AppShell development={false} />);

  fireEvent.click(await screen.findByRole("link", { name: "Editar cadastro" }));
  fireEvent.click(await screen.findByRole("button", { name: "Editar cadastro" }));
  fireEvent.change(screen.getByLabelText("Nome da partida"), {
    target: { value: "Cadastro atualizado" },
  });
  fireEvent.change(screen.getByLabelText("Nome do participante editado 1"), {
    target: { value: "Ana" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Adicionar participante" }));
  fireEvent.change(screen.getByLabelText("Nome do participante editado 6"), {
    target: { value: "Eva" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Remover participante editado 5" }));
  fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));

  await waitFor(async () => {
    const saved = (await listGames()).find(({ id }) => id === game.id);
    assert.equal(saved?.name, "Cadastro atualizado");
    assert.deepEqual(saved?.players.map(({ name }) => name), [
      "Ana",
      "Participante 2",
      "Participante 3",
      "Participante 4",
      "Eva",
    ]);
  });
  assert.equal(await getMatch(game.id), undefined);

  act(() => setHash("#/biblioteca"));
  fireEvent.click(await screen.findByRole("button", { name: "Excluir" }));
  const dialog = await screen.findByRole("dialog", { name: "Excluir partida?" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Excluir" }));
  await waitFor(async () => assert.equal((await listGames()).length, 0));
});

it("creates a 12-player match from a pasted list after live card validation", async () => {
  setHash("#/nova");
  render(<AppShell development={false} />);
  fireEvent.change(screen.getByLabelText("Nome da partida"), {
    target: { value: "Doze na Vila" },
  });
  fireEvent.change(screen.getByLabelText(/Participantes/), {
    target: { value: Array.from({ length: 12 }, (_, index) => `Jogador ${index + 1}`).join("\n") },
  });
  assert.ok(screen.getByText("12/75 participantes"));

  fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
  assert.ok(screen.getByRole("alert").textContent?.includes(
    "A quantidade total de cartas deve ser igual à quantidade de jogadores.",
  ));
  fireEvent.click(screen.getByRole("button", { name: "Informações sobre Lobisomem" }));
  const roleSheet = screen.getByRole("dialog", { name: "Lobisomem" });
  assert.ok(within(roleSheet).getByText(/escolhem em consenso/));
  fireEvent.click(within(roleSheet).getByRole("button", { name: "Fechar" }));
  const addVillager = screen.getByRole("button", { name: "Adicionar carta de Aldeão" });
  for (let count = 0; count < 7; count += 1) fireEvent.click(addVillager);
  assert.ok(screen.getByText("12 cartas para 12 participantes"));
  assert.equal(screen.queryByRole("alert"), null);

  fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
  fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
  fireEvent.click(screen.getByRole("button", { name: "Criar partida" }));

  await waitFor(async () => {
    const game = (await listGames()).find(({ name }) => name === "Doze na Vila");
    assert.ok(game);
    trackedIds.add(game.id);
    assert.equal(game.players.length, 12);
    assert.equal((await getMatch(game.id))?.players.length, 12);
  });
});

it("shows prepared roles one player at a time and starts behind a T3 confirmation", async () => {
  const game = makeGame("screen-distribution");
  const match = createMatch({
    id: game.id,
    name: game.name,
    players: game.players,
    roleCounts: { werewolf: 1, villager: 4 },
    dayDurationMinutes: 5,
  }, () => 0.5);
  await saveGameAndMatch(game, match);
  trackedIds.add(game.id);
  setHash(`#/distribuicao/${game.id}`);
  render(<AppShell development={false} />);

  assert.ok(await screen.findByRole("heading", { name: "Distribuição secreta" }));
  assert.ok(screen.getByText(new RegExp(match.name)));
  fireEvent.click(screen.getByRole("button", { name: "Ver meu papel" }));
  assert.ok(screen.getByText("Papel secreto"));
  fireEvent.click(screen.getByRole("button", { name: "Ocultar e entregar ao próximo" }));
  assert.ok(screen.getByText(/Entregue a carta a/));

  fireEvent.click(screen.getByRole("button", { name: "Visão geral" }));
  assert.ok(screen.getByRole("heading", { name: "Participantes e papéis" }));
  assert.equal(screen.getAllByText(/Lobisomem|Aldeão/).length >= 5, true);
  fireEvent.click(screen.getByRole("button", { name: "Modo guiado" }));
  fireEvent.click(screen.getByRole("button", { name: "Ver meu papel" }));
  fireEvent.click(screen.getByRole("button", { name: "Visão geral" }));
  fireEvent.click(screen.getByRole("button", { name: "Modo guiado" }));
  assert.equal(screen.queryByText("Papel secreto"), null);

  fireEvent.click(screen.getByRole("button", { name: "Começar a noite 1" }));
  const dialog = await screen.findByRole("dialog", { name: "Começar a noite 1?" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Começar a noite 1" }));

  await waitFor(async () => {
    const started = await getMatch(game.id);
    assert.equal(started?.phase, "night");
  });
});

it("preserves the draw when editing names and resets guided distribution after a redraw", async () => {
  const game = makeGame("screen-edit-draw");
  const match = createMatch({
    id: game.id, name: game.name, players: game.players,
    roleCounts: { werewolf: 1, villager: 4 }, dayDurationMinutes: 5,
  }, () => 0.5);
  await saveGameAndMatch(game, match);
  setHash(`#/distribuicao/${game.id}`);
  render(<AppShell development={false} />);

  fireEvent.click(await screen.findByRole("button", { name: "Editar partida" }));
  fireEvent.change(screen.getByLabelText("Nome do participante editado 1"), {
    target: { value: "Novo nome" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Salvar partida" }));
  await waitFor(async () => {
    const saved = await getMatch(game.id);
    assert.equal(saved?.players[0].name, "Novo nome");
    assert.deepEqual(saved?.players.map(({ role }) => role), match.players.map(({ role }) => role));
  });
  fireEvent.click(await screen.findByRole("button", { name: "Ver meu papel" }));
  fireEvent.click(screen.getByRole("button", { name: "Sortear novamente" }));
  const dialog = await screen.findByRole("dialog", { name: "Sortear novamente?" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Sortear novamente" }));
  await waitFor(() => assert.ok(screen.getByRole("button", { name: "Ver meu papel" })));
  assert.equal(screen.queryByText("Papel secreto"), null);
  assert.deepEqual(
    (await getMatch(game.id))?.players.map(({ role }) => role).sort(),
    match.players.map(({ role }) => role).sort(),
  );
});

it("validates and imports backups only after confirmation, preserving other games", async () => {
  const existing = makeGame("screen-backup-existing");
  const incoming = makeGame("screen-backup-imported");
  await saveGame(existing);
  await saveGame(incoming);
  const { createBackup } = await import("../infrastructure/game-repository");
  const backup = await createBackup();
  await deleteGame(incoming.id);
  const file = new dom.window.File([""], "backup.json", { type: "application/json" });
  Object.defineProperty(file, "text", { value: async () => JSON.stringify(backup) });
  setHash("#/backup");
  render(<AppShell development={false} />);

  fireEvent.change(screen.getByLabelText("Selecionar backup"), { target: { files: [file] } });
  const dialog = await screen.findByRole("dialog", { name: "Importar backup?" });
  assert.equal((await listGames()).length, 1);
  fireEvent.click(within(dialog).getByRole("button", { name: "Importar" }));
  assert.ok(await screen.findByText("2 partida(s) importada(s). Os cadastros correspondentes foram atualizados."));
  assert.deepEqual((await listGames()).map(({ id }) => id).sort(), [existing.id, incoming.id].sort());

  const invalid = new dom.window.File([""], "invalid.json");
  Object.defineProperty(invalid, "text", { value: async () => "{" });
  fireEvent.change(screen.getByLabelText("Selecionar backup"), { target: { files: [invalid] } });
  assert.ok(await screen.findByText("O arquivo selecionado não contém JSON válido."));
});

it("filters the catalog while preserving the shared role descriptions", async () => {
  const { ROLE_SUMMARIES, ROLE_MORE_INFO } = await import("../content/roles");
  setHash("#/personagens");
  render(<AppShell development={false} />);
  fireEvent.change(screen.getByLabelText("Buscar personagem"), { target: { value: "Vidente" } });
  assert.ok(screen.getByRole("heading", { name: "Vidente" }));
  assert.ok(screen.getByText(ROLE_SUMMARIES.seer));
  assert.ok(screen.getByText(ROLE_MORE_INFO.seer![0]));
  assert.equal(screen.queryByRole("heading", { name: "Lobisomem" }), null);
});

it("creates a valid five-player match with the initial card composition", async () => {
  setHash("#/nova");
  render(<AppShell development={false} />);
  fireEvent.change(screen.getByLabelText("Nome da partida"), {
    target: { value: "Mesa de Cinco" },
  });
  fireEvent.change(screen.getByLabelText(/Participantes/), {
    target: { value: "Ana\nBeto\nCaio\nDora\nEva" },
  });

  fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
  fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
  fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
  fireEvent.click(screen.getByRole("button", { name: "Criar partida" }));

  await waitFor(async () => {
    const game = (await listGames()).find(({ name }) => name === "Mesa de Cinco");
    assert.ok(game);
    trackedIds.add(game.id);
    const match = await getMatch(game.id);
    assert.equal(match?.players.length, 5);
    assert.equal(match?.phase, "prepared");
  });
});

it("creates a valid match with the maximum 75 participants", async () => {
  setHash("#/nova");
  render(<AppShell development={false} />);
  fireEvent.change(screen.getByLabelText("Nome da partida"), {
    target: { value: "Mesa Completa" },
  });
  fireEvent.change(screen.getByLabelText(/Participantes/), {
    target: {
      value: Array.from({ length: 75 }, (_, index) => `Jogador ${index + 1}`).join("\n"),
    },
  });
  assert.ok(screen.getByText("75/75 participantes"));

  fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
  for (const role of ["Guarda-costas", "Bruxa", "Vidente"]) {
    fireEvent.click(screen.getByRole("button", { name: `Remover carta de ${role}` }));
  }
  const addVillager = screen.getByRole("button", { name: "Adicionar carta de Aldeão" });
  for (let count = 0; count < 73; count += 1) fireEvent.click(addVillager);
  assert.ok(screen.getByText("75 cartas para 75 participantes"));
  assert.equal(screen.queryByRole("alert"), null);

  fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
  fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
  fireEvent.click(screen.getByRole("button", { name: "Criar partida" }));

  await waitFor(async () => {
    const game = (await listGames()).find(({ name }) => name === "Mesa Completa");
    assert.ok(game);
    trackedIds.add(game.id);
    assert.equal(game.players.length, 75);
    assert.equal((await getMatch(game.id))?.players.length, 75);
  });
});

it("deletes a game and its progress only after T3 confirmation", async () => {
  const game = makeGame("screen-delete");
  const match = startMatch(createMatch({
    id: game.id,
    name: game.name,
    players: game.players,
    roleCounts: { werewolf: 1, villager: 4 },
    dayDurationMinutes: 5,
  }, () => 0.5));
  await saveGameAndMatch(game, match);
  setHash("#/biblioteca");
  render(<AppShell development={false} />);

  fireEvent.click(await screen.findByRole("button", { name: "Excluir" }));
  const dialog = await screen.findByRole("dialog", { name: "Excluir partida?" });
  assert.ok(within(dialog).getByText(/Partida screen-delete/));
  assert.ok(within(dialog).getByText(/removidos deste dispositivo/));

  fireEvent.click(within(dialog).getByRole("button", { name: "Excluir" }));
  assert.ok(await screen.findByText("Nenhuma partida por aqui."));
  assert.equal(await getMatch(game.id), undefined);
  assert.deepEqual(await listGames(), []);
});

it("shows a retryable error when saved records cannot be read", async () => {
  const game = makeGame("screen-corrupt-base");
  await saveGame(game);
  trackedIds.add("screen-corrupt-entry");
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.open("werewolf-god", 2);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      const transaction = database.transaction("games", "readwrite");
      transaction.objectStore("games").put({ id: "screen-corrupt-entry" });
      transaction.oncomplete = () => {
        database.close();
        resolve();
      };
      transaction.onerror = () => {
        database.close();
        reject(transaction.error);
      };
    };
  });
  setHash("#/biblioteca");
  render(<AppShell development={false} />);

  const alert = await screen.findByRole("alert");
  assert.match(alert.textContent ?? "", /dados de partida inválidos/);
  assert.ok(screen.getByRole("button", { name: "Tentar novamente" }));

  await act(async () => deleteGame("screen-corrupt-entry"));
  trackedIds.delete("screen-corrupt-entry");
});

it("plays a whole match from setup to the final summary using only the new screens", async () => {
  setHash("#/nova");
  render(<AppShell development={false} />);
  fireEvent.change(screen.getByLabelText("Nome da partida"), { target: { value: "Mesa de ponta a ponta" } });
  fireEvent.change(screen.getByLabelText(/Participantes/), { target: { value: "Ana\nBeto\nCaio\nDora\nEva" } });
  for (let step = 0; step < 3; step += 1) fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
  fireEvent.click(screen.getByRole("button", { name: "Criar partida" }));

  assert.ok(await screen.findByRole("heading", { name: "Distribuição secreta" }));
  const game = (await listGames()).find(({ name }) => name === "Mesa de ponta a ponta");
  assert.ok(game);
  trackedIds.add(game.id);
  fireEvent.click(screen.getByRole("button", { name: "Começar a noite 1" }));
  const startDialog = await screen.findByRole("dialog", { name: "Começar a noite 1?" });
  fireEvent.click(within(startDialog).getByRole("button", { name: "Começar a noite 1" }));
  await screen.findByRole("region", { name: "Guia da partida" }, { timeout: 5000 });
  assert.equal(window.location.hash, `#/guia/${game.id}`);

  // O guia ignora toques logo após um commit; avança o relógio em vez de esperar.
  const realNow = Date.now;
  let skewMs = 0;
  Date.now = () => realNow() + skewMs;
  try {
    for (let step = 0; step < 200; step += 1) {
      if (screen.queryByRole("heading", { level: 1, name: "Fim de jogo" })) break;
      skewMs += 500;
      const guide = screen.getByRole("region", { name: "Guia da partida" });
      await waitFor(() => {
        const current = guide.querySelector(".guide-player__sr-only")?.textContent?.replace(/^Passo \d+ de \d+: /, "");
        assert.equal(guide.querySelectorAll(".guide-player__slide").length, 1);
        assert.equal(guide.querySelector("h1")?.textContent, current);
      });
      for (const group of within(guide).queryAllByRole("radiogroup")) {
        if (within(group).queryAllByRole("radio").some((radio) => radio.getAttribute("aria-checked") === "true")) continue;
        const choices = within(group).queryAllByRole("radio").filter((radio) => !radio.hasAttribute("disabled"));
        if (choices.length) fireEvent.click(choices[choices.length - 1]);
      }
      const nav = guide.querySelector(".guide-player__nav") as HTMLElement;
      const currentPrimary = () => within(nav).getAllByRole("button").at(-1) as HTMLButtonElement;
      const position = () => `${guide.querySelector(".guide-player__sr-only")?.textContent} ${currentPrimary().textContent}`;
      const before = position();
      const end = within(guide).queryByRole("button", { name: "Encerrar discussão" });
      if (end) {
        fireEvent.click(end);
      } else {
        await waitFor(() => assert.equal(currentPrimary().disabled, false));
        fireEvent.click(currentPrimary());
      }
      await waitFor(() => assert.ok(screen.queryByRole("dialog") || position() !== before));
      const dialog = screen.queryByRole("dialog");
      if (dialog) {
        fireEvent.click(within(dialog).getByRole("button", { name: "Confirmar" }));
        await waitFor(() => assert.equal(screen.queryByRole("dialog"), null));
        await waitFor(() => assert.notEqual(position(), before));
      }
      await waitFor(() => assert.ok(within(guide).getByText("Salvo")));
    }
  } finally {
    Date.now = realNow;
  }

  assert.ok(screen.getByRole("heading", { level: 1, name: "Fim de jogo" }));
  assert.equal(screen.queryByRole("heading", { name: /Sua mesa/ }), null);
  assert.equal((await getMatch(game.id))?.phase, "finished");
});

it("restarts a finished match after editing participants from its summary", async () => {
  const game = makeGame("screen-replay-edit-roster");
  const prepared = createMatch({
    id: game.id, name: game.name, players: game.players,
    roleCounts: { werewolf: 1, villager: 4 }, dayDurationMinutes: 5,
  });
  await saveGameAndMatch(game, { ...prepared, phase: "finished", winner: "villagers" });
  setHash(`#/guia/${game.id}`);
  render(<AppShell development={false} />);

  assert.ok(await screen.findByRole("heading", { level: 1, name: "Fim de jogo" }));
  fireEvent.click(screen.getByRole("button", { name: "Jogar novamente e editar participantes" }));
  assert.ok(await screen.findByRole("heading", { name: "Editar cadastro" }));
  fireEvent.change(screen.getByLabelText("Nome do participante editado 1"), {
    target: { value: "Ana" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Adicionar participante" }));
  fireEvent.change(screen.getByLabelText("Nome do participante editado 6"), {
    target: { value: "Eva" },
  });

  const originalConfirm = window.confirm;
  window.confirm = () => true;
  try {
    fireEvent.click(screen.getByRole("button", { name: "Salvar e sortear novamente" }));
  } finally {
    window.confirm = originalConfirm;
  }

  assert.ok(await screen.findByRole("heading", { name: "Distribuição secreta" }));
  const replay = await getMatch(game.id);
  assert.equal(replay?.phase, "prepared");
  assert.equal(replay?.players.length, 6);
  assert.equal(replay?.players.find(({ name }) => name === "Ana")?.id, game.players[0].id);
  assert.equal(replay?.players.some(({ name }) => name === "Eva"), true);
  assert.deepEqual(replay?.history, []);
});

const originalTransaction = IDBDatabase.prototype.transaction;

function stubTransaction(value: IDBDatabase["transaction"]) {
  Object.defineProperty(IDBDatabase.prototype, "transaction", { configurable: true, value });
}

afterEach(() => stubTransaction(originalTransaction));

function nightMatch(game: ReturnType<typeof makeGame>) {
  return startMatch(createMatch({
    id: game.id, name: game.name, players: game.players,
    roleCounts: { werewolf: 1, villager: 4 }, dayDurationMinutes: 5,
  }, () => 0.5));
}

async function putRawMatch(id: string, record: unknown) {
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.open("werewolf-god", 2);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      const transaction = database.transaction("matches", "readwrite");
      transaction.objectStore("matches").put({ id, ...(record as object) });
      transaction.oncomplete = () => { database.close(); resolve(); };
      transaction.onerror = () => { database.close(); reject(transaction.error); };
    };
  });
}

it("offers recovery in the guide when the saved state has no matching step", async () => {
  const game = makeGame("screen-unexpected-state");
  const match = nightMatch(game);
  await saveGameAndMatch(game, { ...match, night: { ...match.night!, nextCallIndex: 99 } });
  setHash(`#/guia/${game.id}`);
  render(<AppShell development={false} />);

  assert.ok(await screen.findByRole("heading", { level: 1, name: "Não foi possível continuar esta partida" }, { timeout: 5000 }));
  assert.ok(screen.getByRole("button", { name: "Exportar backup" }));
  assert.ok(screen.getAllByRole("link", { name: "Voltar à Biblioteca" }).length > 0);
});

it("blocks a corrupted saved match with retry, backup and library options", async () => {
  const game = makeGame("screen-corrupt-match");
  await saveGameAndMatch(game, nightMatch(game));
  await putRawMatch(game.id, { version: 1, match: { id: game.id, phase: "night" } });
  setHash(`#/guia/${game.id}`);
  render(<AppShell development={false} />);

  const alert = await screen.findByRole("alert");
  assert.match(alert.textContent ?? "", /progresso salvo é inválido/);
  assert.equal(screen.queryByRole("region", { name: "Guia da partida" }), null);
  assert.ok(screen.getByRole("button", { name: "Tentar novamente" }));
  assert.equal(screen.getByRole("link", { name: "Abrir backup e importação" }).getAttribute("href"), "#/backup");
  assert.equal(screen.getAllByRole("link", { name: "Voltar à Biblioteca" })[0].getAttribute("href"), "#/biblioteca");

  await putRawMatch(game.id, { version: 1, match: nightMatch(game) });
  fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
  assert.ok(await screen.findByRole("region", { name: "Guia da partida" }, { timeout: 5000 }));
});

it("recovers from a storage failure when opening the guide", async () => {
  const game = makeGame("screen-idb-failure");
  await saveGameAndMatch(game, nightMatch(game));
  stubTransaction(() => {
    throw new Error("Falha simulada do IndexedDB");
  });
  setHash(`#/guia/${game.id}`);
  render(<AppShell development={false} />);

  const alert = await screen.findByRole("alert");
  assert.match(alert.textContent ?? "", /Falha simulada do IndexedDB/);

  stubTransaction(originalTransaction);
  fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
  assert.ok(await screen.findByRole("region", { name: "Guia da partida" }, { timeout: 5000 }));
});

it("resumes every saved phase of a match at the live slide of the engine", async () => {
  const game = makeGame("screen-resume-matrix");
  const states = new Map<string, ReturnType<typeof startMatch>>();
  await playMatch({ ...createFuzzMatch(3, 8), id: game.id, name: game.name }, "ui-resume", {
    slidesOnly: true,
    onState: (state) => {
      const key = state.phase === "discussion" ? `discussion:${state.discussion!.status}` : state.phase;
      if (!states.has(key)) states.set(key, state);
    },
  });
  for (const covered of ["prepared", "night", "dawn", "discussion:running", "voting", "ready-for-night", "finished"]) {
    assert.ok(states.has(covered), `sem estado em ${covered}`);
  }

  for (const [key, state] of states) {
    await saveGameAndMatch(game, state);
    setHash(`#/guia/${game.id}`);
    render(<AppShell development={false} />);
    const live = getLiveSlide(state);
    assert.ok(live, key);
    const guide = await screen.findByRole("region", { name: "Guia da partida" }, { timeout: 5000 });
    assert.equal(guide.querySelector("h1")?.textContent, live.title, key);
    assert.equal(screen.queryByRole("heading", { name: "Não foi possível continuar esta partida" }), null, key);
    cleanup();
    setHash("#/");
  }
});
