import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { JSDOM } from "jsdom";
import { resolveNight, startMatch, submitNightCall } from "../domain/match-engine";
import type { MatchPlayer, MatchState } from "../domain/match";
import { createMatch } from "../domain/match-setup";
import type { RoleId } from "../domain/ruleset-v1";
import { createGame } from "../domain/game";
import { deleteGame, getMatch, saveGame, saveMatch } from "../infrastructure/game-repository";

const dom = new JSDOM("<!doctype html><html><head><meta name=\"theme-color\" content=\"#17151C\"></head><body></body></html>", {
  url: "http://localhost/#/guia/teste",
});
dom.window.document.documentElement.lang = "pt-BR";
dom.window.document.title = "Werewolf Moderator";
dom.window.setInterval = () => 1;
dom.window.clearInterval = () => undefined;
Object.defineProperties(globalThis, {
  window: { configurable: true, value: dom.window },
  document: { configurable: true, value: dom.window.document },
  navigator: { configurable: true, value: dom.window.navigator },
});
Object.assign(globalThis, {
  HTMLElement: dom.window.HTMLElement,
  Element: dom.window.Element,
  Node: dom.window.Node,
  Event: dom.window.Event,
  CustomEvent: dom.window.CustomEvent,
  KeyboardEvent: dom.window.KeyboardEvent,
  MouseEvent: dom.window.MouseEvent,
  MutationObserver: dom.window.MutationObserver,
  getComputedStyle: dom.window.getComputedStyle,
  IS_REACT_ACT_ENVIRONMENT: true,
});

const { act, cleanup, fireEvent, render, screen, waitFor, within } = await import("@testing-library/react");
const { GuidePlayer } = await import("./GuidePlayer");
const { CHARACTER_GUIDES } = await import("./character-guides");
const axe = (await import("axe-core")).default;
const originalTransaction = IDBDatabase.prototype.transaction;

afterEach(() => {
  cleanup();
  Object.defineProperty(IDBDatabase.prototype, "transaction", {
    configurable: true,
    value: originalTransaction,
  });
  Reflect.deleteProperty(dom.window.navigator, "wakeLock");
});

function createFixture(roles: RoleId[]): MatchState {
  const players = roles.map((_, index) => ({ id: `player-${index + 1}`, name: `Player ${index + 1}` }));
  const roleCounts = roles.reduce<Partial<Record<RoleId, number>>>((counts, role) => {
    counts[role] = (counts[role] ?? 0) + 1;
    return counts;
  }, {});
  const match = createMatch(
    { id: "guide-player", name: "Guia", players, roleCounts, dayDurationMinutes: 1 },
    () => 0.5,
  );
  return {
    ...match,
    players: players.map<MatchPlayer>((player, index) => ({ ...player, role: roles[index], status: "alive" })),
  };
}

const ROLES: RoleId[] = ["werewolf", "bodyguard", "villager", "villager", "villager"];
const attack = { kind: "werewolf-attack", targetId: "player-3" } as const;

const nightStart = () => startMatch(createFixture(ROLES));
const afterWerewolf = () => submitNightCall(nightStart(), "werewolf", attack);
const atDawn = () => {
  const bodyguard = submitNightCall(afterWerewolf(), "bodyguard", { kind: "bodyguard-protect", targetId: "player-4" });
  return resolveNight(bodyguard).match;
};

function renderPlayer(initialMatch: MatchState, props: Partial<Parameters<typeof GuidePlayer>[0]> = {}) {
  const seen: { match?: MatchState } = {};
  const result = render(
    <GuidePlayer
      disableAnimation
      initialMatch={initialMatch}
      keepAwake={false}
      renderSlide={({ match, payload, readOnly, setPayload, slide }) => {
        seen.match = match;
        return (
          <div>
            {slide.kind === "choose" && !readOnly && (
              <button onClick={() => setPayload({ ...payload, target: "player-3" })} type="button">
                Escolher Player 3
              </button>
            )}
          </div>
        );
      }}
      {...props}
    />,
  );
  return { ...result, seen };
}

function renderDefaultPlayer(initialMatch: MatchState) {
  return render(
    <GuidePlayer
      disableAnimation
      initialMatch={initialMatch}
      keepAwake={false}
    />,
  );
}

const button = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
const heading = () => screen.getByRole("heading", { level: 1 });

async function settle() {
  await waitFor(() => assert.ok(screen.getByText("Salvo")));
}

describe("GuidePlayer", () => {
  it("passes automated accessibility audits on setup and confirmation slides", async () => {
    renderDefaultPlayer(nightStart());

    const setupAudit = await axe.run(document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
      rules: { "color-contrast": { enabled: false } },
    });
    assert.deepEqual(
      setupAudit.violations.map((violation) => ({
        id: violation.id,
        targets: violation.nodes.map((node) => node.target),
      })),
      [],
    );

    cleanup();
    renderDefaultPlayer(createFixture(ROLES));
    fireEvent.click(button("Concluir"));

    const confirmAudit = await axe.run(document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
      rules: { "color-contrast": { enabled: false } },
    });
    assert.deepEqual(
      confirmAudit.violations.map((violation) => ({
        id: violation.id,
        targets: violation.nodes.map((node) => node.target),
      })),
      [],
    );
  });

  it("keeps roles hidden in the menu, shows detailed history and confirms exit", async () => {
    renderDefaultPlayer(atDawn());
    assert.equal(screen.queryByRole("button", { name: "Reiniciar partida" }), null);
    fireEvent.click(button("Abrir menu da partida"));
    fireEvent.click(button("Mesa"));
    const details = screen.getAllByText("ver papel").map((summary) => summary.parentElement as HTMLDetailsElement);
    assert.ok(details.every((item) => !item.open));
    fireEvent.click(button("Histórico"));
    assert.ok(screen.getByText(/Ações: Lobisomem: Escolheram eliminar Player 3/));
    assert.ok(screen.getByText(/Protegidos: Player 4/));
    fireEvent.click(button("Voltar à Biblioteca"));
    assert.ok(await screen.findByRole("dialog", { name: "Sair da partida?" }));
  });

  it("only opens distribution after a restarted match is saved successfully", async () => {
    window.history.replaceState(null, "", "/#/guia/teste");
    const match = nightStart();
    await saveMatch(match);
    renderDefaultPlayer(match);
    Object.defineProperty(IDBDatabase.prototype, "transaction", {
      configurable: true,
      value() { throw new Error("Falha simulada do IndexedDB"); },
    });
    fireEvent.click(button("Abrir menu da partida"));
    fireEvent.click(button("Reiniciar partida"));
    const dialog = await screen.findByRole("dialog", { name: "Reiniciar partida?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Reiniciar" }));
    await waitFor(() => assert.ok(screen.getByText("Erro ao salvar")));
    assert.equal(window.location.hash, "#/guia/teste");

    Object.defineProperty(IDBDatabase.prototype, "transaction", {
      configurable: true,
      value: originalTransaction,
    });
    fireEvent.click(button("Tentar novamente"));
    await waitFor(() => assert.equal(window.location.hash, "#/distribuicao/guide-player"));
    assert.equal((await getMatch("guide-player"))?.phase, "prepared");
  });

  it("renderiza o portão de preparação com texto e avanço acessíveis", async () => {
    renderDefaultPlayer(createFixture(ROLES));

    assert.equal(heading().textContent, "Começar a primeira noite");
    assert.ok(screen.getByText("A primeira noite vai começar; confira se todos estão prontos."));
    assert.equal(button("Concluir").disabled, false);
    await waitFor(() => assert.equal(document.activeElement, heading()));
    await settle();
  });

  it("pauses and resumes the discussion from its primary action", async () => {
    const now = Date.now();
    const match: MatchState = {
      ...createFixture(ROLES),
      phase: "discussion",
      round: 1,
      discussion: { status: "running", remainingMs: 60_000, startedAtMs: now },
    };
    renderDefaultPlayer(match);

    assert.ok(screen.getByRole("timer", { name: /Tempo restante:/ }));
    assert.equal(button("Pausar discussão").disabled, false);
    fireEvent.click(button("Pausar discussão"));

    await waitFor(() => assert.ok(button("Retomar discussão")));
    assert.ok(screen.getByText("Discussão pausada"));
    await new Promise((resolve) => setTimeout(resolve, 450));
    fireEvent.click(button("Retomar discussão"));
    await waitFor(() => assert.ok(button("Pausar discussão")));
    assert.ok(screen.getByText("Discussão em andamento"));
    await settle();
  });

  it("uses the vote result action label to start the next night", async () => {
    const match: MatchState = {
      ...createFixture(ROLES),
      phase: "ready-for-night",
      round: 1,
      history: [{
        type: "vote-resolved",
        round: 1,
        outcome: "annulled-majority",
        annulVotes: 3,
        counts: {},
      }],
    };
    renderDefaultPlayer(match);

    assert.equal(button("Começar a noite 2").disabled, false);
    fireEvent.click(button("Começar a noite 2"));
    const dialog = await screen.findByRole("dialog", { name: "Confirmar decisão" });
    assert.ok(within(dialog).getByText("A noite 2 vai começar."));
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirmar" }));

    await waitFor(() => assert.equal(heading().textContent, "A vila vai dormir"));
    await settle();
  });

  it("replays a finished match with the same players and composition", async () => {
    const finished: MatchState = {
      ...createFixture(ROLES),
      phase: "finished",
      winner: "villagers",
    };
    renderDefaultPlayer(finished);

    fireEvent.click(button("Jogar novamente com as mesmas pessoas"));
    await waitFor(() => assert.equal(heading().textContent, "Começar a primeira noite"));
    await settle();
    const replay = await getMatch("guide-player");
    assert.equal(replay?.phase, "prepared");
    assert.equal(replay?.players.length, ROLES.length);
    assert.deepEqual(
      replay?.players.map(({ role }) => role).sort(),
      ROLES.slice().sort(),
    );
  });

  it("mostra a fala, o grupo chamado e quem volta a dormir", async () => {
    renderDefaultPlayer(afterWerewolf());

    assert.equal(heading().textContent, CHARACTER_GUIDES.bodyguard.wake.title);
    assert.ok(screen.getByText("Lobisomem volta a dormir."));
    assert.ok(screen.getByRole("list", { name: "Guarda-costas chamados" }));
    assert.ok(screen.getByText("Player 2"));
    await settle();
  });

  it("mostra o anúncio público sem revelar papel ou ação", async () => {
    const roles: RoleId[] = ["werewolf", "villager", "villager", "villager", "villager"];
    const afterAttack = submitNightCall(
      startMatch(createFixture(roles)),
      "werewolf",
      { kind: "werewolf-attack", targetId: "player-3" },
    );
    const resolved = resolveNight(afterAttack).match;
    renderDefaultPlayer(resolved);

    assert.equal(heading().textContent, "Amanhecer");
    assert.ok(screen.getByText("Player 3 não sobreviveu à noite."));
    assert.equal(screen.queryByText(/Lobisomem|Aldeão/), null);
    await settle();
  });

  it("mantém instruções e notas privadas em um cartão identificado como secreto", async () => {
    const roles: RoleId[] = ["werewolf", "spellcaster", "villager", "villager", "villager"];
    const started = startMatch(createFixture(roles));
    const afterAttack = submitNightCall(started, "werewolf", {
      kind: "werewolf-attack",
      targetId: "player-3",
    });
    const afterSpellcaster = submitNightCall(afterAttack, "spellcaster", {
      kind: "spellcaster-silence",
      targetId: "player-4",
    });
    renderDefaultPlayer(resolveNight(afterSpellcaster).match);

    assert.equal(heading().textContent, "Amanhecer");
    fireEvent.click(button("Próximo"));
    assert.equal(heading().textContent, "Só para você");
    assert.ok(screen.getByText("Só você vê — não anuncie à vila."));
    assert.ok(screen.getByText("Player 4 está silenciado durante a discussão."));
    await settle();
  });

  it("resume as ações da noite por papel sem oferecer edição", async () => {
    const nightResolution = submitNightCall(afterWerewolf(), "bodyguard", {
      kind: "bodyguard-protect",
      targetId: "player-4",
    });
    renderDefaultPlayer(nightResolution);

    assert.equal(heading().textContent, "Fim da noite");
    assert.ok(screen.getByRole("region", { name: "Ações da noite" }));
    assert.ok(screen.getByText("Escolheram eliminar Player 3."));
    assert.ok(screen.getByText("Protegeu Player 4."));
    assert.equal(screen.queryByRole("button", { name: /editar/i }), null);
    await settle();
  });

  it("revisa slides passados sem chamar o motor", async () => {
    const start = afterWerewolf();
    const { seen } = renderPlayer(start);

    assert.equal(heading().textContent, CHARACTER_GUIDES.bodyguard.wake.title);
    fireEvent.click(button("Voltar"));
    assert.equal(heading().textContent, CHARACTER_GUIDES.werewolf.input?.prompt);
    assert.ok(screen.getByText("Somente leitura"));
    assert.ok(screen.getByText(/não pode ser alterado/));
    assert.equal(screen.queryByRole("button", { name: "Escolher Player 3" }), null);

    fireEvent.click(button("Próximo"));
    assert.equal(heading().textContent, CHARACTER_GUIDES.bodyguard.wake.title);
    assert.equal(seen.match, start);
    assert.equal(button("Voltar").disabled, false);
  });

  it("pede confirmação antes de qualquer decisão e só registra ao confirmar", async () => {
    const start = nightStart();
    const { seen } = renderPlayer(start);

    fireEvent.click(button("Próximo"));
    fireEvent.click(button("Próximo"));
    assert.equal(heading().textContent, CHARACTER_GUIDES.werewolf.input?.prompt);
    assert.equal(button("Confirmar").disabled, true);
    assert.ok(screen.getByText(/precisa registrar sua ação/));

    fireEvent.click(button("Escolher Player 3"));
    fireEvent.click(button("Confirmar"));
    let dialog = await screen.findByRole("dialog", { name: "Confirmar decisão" });
    assert.ok(within(dialog).getByText(/Player 3/));
    assert.ok(within(dialog).getByText("Não poderá ser alterado."));

    fireEvent.click(within(dialog).getByRole("button", { name: "Alterar" }));
    await waitFor(() => assert.equal(screen.queryByRole("dialog"), null));
    assert.equal(seen.match, start);

    fireEvent.click(button("Confirmar"));
    dialog = await screen.findByRole("dialog", { name: "Confirmar decisão" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirmar" }));

    await waitFor(() => assert.equal(heading().textContent, CHARACTER_GUIDES.bodyguard.wake.title));
    assert.equal(seen.match?.night?.actions.length, 1);
    assert.ok(screen.getByText(/Registrado: .*Player 3/));
    await settle();
    assert.equal((await getMatch("guide-player"))?.night?.actions.length, 1);
  });

  it("uses the default choice renderer to confirm and record a single target", async () => {
    const start = nightStart();
    renderDefaultPlayer(start);

    fireEvent.click(button("Próximo"));
    fireEvent.click(button("Próximo"));
    assert.equal(heading().textContent, CHARACTER_GUIDES.werewolf.input?.prompt);
    fireEvent.click(screen.getByRole("radio", { name: "Player 3" }));
    assert.equal(button("Confirmar").disabled, false);

    fireEvent.click(button("Confirmar"));
    const dialog = await screen.findByRole("dialog", { name: "Confirmar decisão" });
    assert.ok(within(dialog).getByText(/Player 3/));
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirmar" }));

    await waitFor(() => assert.equal(heading().textContent, CHARACTER_GUIDES.bodyguard.wake.title));
    await settle();
    const saved = await getMatch("guide-player");
    assert.deepEqual(saved?.night?.actions[0], {
      role: "werewolf",
      action: { kind: "werewolf-attack", targetId: "player-3" },
    });
  });

  it("confirms the Witch's two independent powers from the default renderer", async () => {
    const roles: RoleId[] = ["werewolf", "witch", "villager", "villager", "villager"];
    const afterAttack = submitNightCall(
      startMatch(createFixture(roles)),
      "werewolf",
      { kind: "werewolf-attack", targetId: "player-3" },
    );
    renderDefaultPlayer(afterAttack);

    assert.equal(heading().textContent, CHARACTER_GUIDES.witch.wake.title);
    fireEvent.click(button("Próximo"));
    assert.equal(heading().textContent, CHARACTER_GUIDES.witch.input?.prompt);
    fireEvent.click(within(screen.getByRole("region", { name: "Proteger" })).getByRole("radio", { name: "Player 4" }));
    fireEvent.click(within(screen.getByRole("region", { name: "Eliminar" })).getByRole("radio", { name: "Player 5" }));
    fireEvent.click(button("Confirmar"));

    const dialog = await screen.findByRole("dialog", { name: "Confirmar decisão" });
    assert.ok(within(dialog).getByText(/Player 4/));
    assert.ok(within(dialog).getByText(/Player 5/));
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirmar" }));

    await waitFor(() => assert.equal(heading().textContent, "Fim da noite"));
    await settle();
    const saved = await getMatch("guide-player");
    assert.deepEqual(saved?.night?.actions[1], {
      role: "witch",
      action: {
        kind: "witch",
        protectTargetId: "player-4",
        eliminateTargetId: "player-5",
      },
    });
  });

  it("registra apenas um commit em toque duplo", async () => {
    const { seen } = renderPlayer(atDawn());

    assert.equal(seen.match?.phase, "dawn");
    const next = button("Próximo");
    fireEvent.click(next);
    fireEvent.click(next);

    await waitFor(() => assert.equal(seen.match?.phase, "discussion"));
    assert.equal(seen.match?.discussion?.status, "running");
    await settle();
  });

  it("retoma no slide do ponto em que a noite parou", async () => {
    await saveMatch(afterWerewolf());
    const stored = await getMatch("guide-player");
    assert.ok(stored);

    renderPlayer(stored);

    assert.equal(heading().textContent, CHARACTER_GUIDES.bodyguard.wake.title);
    assert.ok(screen.getByText(`Passo 4 de 6: ${CHARACTER_GUIDES.bodyguard.wake.title}`));
    await waitFor(() => assert.equal(document.activeElement, heading()));
  });

  it("mostra o slide de recuperação quando o estado salvo não tem etapa", () => {
    const night = nightStart();
    renderDefaultPlayer({ ...night, night: { ...night.night!, nextCallIndex: 99 } });

    assert.equal(heading().textContent, "Não foi possível continuar esta partida");
    assert.ok(screen.getByRole("button", { name: "Exportar backup" }));
    assert.equal(screen.getByRole("link", { name: "Voltar à Biblioteca" }).getAttribute("href"), "#/biblioteca");
    assert.equal(screen.queryByRole("button", { name: "Próximo" }), null);
    assert.equal((screen.getByRole("button", { name: "Voltar" }) as HTMLButtonElement).disabled, true);
  });

  it("exporta o backup a partir do slide de recuperação e informa falhas", async () => {
    const night = nightStart();
    await saveGame(createGame({ id: night.id, name: night.name, players: night.players, createdAt: "2026-01-01T00:00:00.000Z" }));
    await saveMatch(night);
    renderDefaultPlayer({ ...night, night: { ...night.night!, nextCallIndex: 99 } });
    const originalClick = dom.window.HTMLAnchorElement.prototype.click;
    const downloads: string[] = [];
    dom.window.HTMLAnchorElement.prototype.click = function click(this: HTMLAnchorElement) {
      downloads.push(this.download);
    };

    try {
      fireEvent.click(button("Exportar backup"));
      await waitFor(() => assert.ok(screen.getByText(/Backup de \d+ partida\(s\) exportado/)));
      assert.match(downloads[0], /^werewolf-god-backup-\d{4}-\d{2}-\d{2}\.json$/);

      Object.defineProperty(IDBDatabase.prototype, "transaction", {
        configurable: true,
        value() {
          throw new Error("Falha simulada do IndexedDB");
        },
      });
      fireEvent.click(button("Exportar backup"));
      await waitFor(() => assert.ok(screen.getByText(/Não foi possível exportar o backup: Falha simulada/)));
    } finally {
      dom.window.HTMLAnchorElement.prototype.click = originalClick;
      Object.defineProperty(IDBDatabase.prototype, "transaction", { configurable: true, value: originalTransaction });
      await deleteGame(night.id);
    }
  });

  it("intercepta o Voltar do sistema sem sair do app", async () => {
    let exits = 0;
    renderPlayer(nightStart(), { onExit: () => exits++ });
    const href = window.location.href;
    const entries = window.history.length;
    const pressBack = () => act(() => {
      window.dispatchEvent(new window.PopStateEvent("popstate", { state: null }));
    });

    pressBack();
    let dialog = await screen.findByRole("dialog", { name: "Sair da partida?" });
    assert.equal(exits, 0);
    assert.equal(window.location.href, href);
    assert.equal(window.history.length, entries + 1);

    fireEvent.click(within(dialog).getByRole("button", { name: "Ficar" }));
    await waitFor(() => assert.equal(screen.queryByRole("dialog"), null));

    fireEvent.click(button("Próximo"));
    pressBack();
    assert.equal(screen.queryByRole("dialog"), null);
    assert.equal(heading().textContent, "A vila vai dormir");

    pressBack();
    dialog = await screen.findByRole("dialog", { name: "Sair da partida?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Sair" }));
    assert.equal(exits, 1);
  });

  it("bloqueia o avanço com mensagem quando o IndexedDB falha", async () => {
    const { seen } = renderPlayer(atDawn());
    Object.defineProperty(IDBDatabase.prototype, "transaction", {
      configurable: true,
      value() {
        throw new Error("Falha simulada do IndexedDB");
      },
    });

    fireEvent.click(button("Próximo"));
    await waitFor(() => assert.ok(screen.getByText("Erro ao salvar")));

    assert.equal(seen.match?.phase, "discussion");
    assert.equal(button("Pausar discussão").disabled, true);
    assert.ok(screen.getAllByText(/Falha simulada do IndexedDB/).length > 0);

    Object.defineProperty(IDBDatabase.prototype, "transaction", {
      configurable: true,
      value: originalTransaction,
    });
    fireEvent.click(button("Tentar novamente"));
    await settle();
    assert.equal(button("Pausar discussão").disabled, false);
  });

  it("navega por teclado, aplica o tema da fase e mantém a tela acesa", async () => {
    let requests = 0;
    let releases = 0;
    Object.defineProperty(dom.window.navigator, "wakeLock", {
      configurable: true,
      value: {
        request: async () => {
          requests++;
          return { released: false, release: async () => void releases++ };
        },
      },
    });
    const { container, unmount } = renderPlayer(nightStart(), { keepAwake: true });

    assert.equal(container.querySelector("section")?.getAttribute("data-theme"), "night");
    assert.equal(
      document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.content,
      "#0B1020",
    );
    await waitFor(() => assert.equal(requests, 1));

    fireEvent.keyDown(document.body, { key: "ArrowRight" });
    assert.equal(heading().textContent, CHARACTER_GUIDES.werewolf.wake.title);
    fireEvent.keyDown(document.body, { key: "ArrowLeft" });
    assert.equal(heading().textContent, "A vila vai dormir");

    unmount();
    assert.equal(releases, 1);
    assert.equal(document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.content, "#17151C");
  });

  it("usa o tema diurno no amanhecer", () => {
    const { container } = renderPlayer(atDawn());
    assert.equal(container.querySelector("section")?.getAttribute("data-theme"), "day");
  });
});
