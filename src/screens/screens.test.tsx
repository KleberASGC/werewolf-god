import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { afterEach, it } from "node:test";
import { JSDOM } from "jsdom";
import { createGame } from "../domain/game";
import { startMatch } from "../domain/match-engine";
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
