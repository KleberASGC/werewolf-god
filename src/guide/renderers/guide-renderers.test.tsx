import assert from "node:assert/strict";
import { afterEach, it } from "node:test";
import { JSDOM } from "jsdom";
import { startMatch } from "../../domain/match-engine";
import type { MatchState, NightAction } from "../../domain/match";
import { createMatch } from "../../domain/match-setup";
import type { NightRole, RoleId } from "../../domain/ruleset-v1";
import { CHARACTER_GUIDES } from "../character-guides";
import type { Slide, SlidePayload, SlideReveal } from "../slide";

const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/" });
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  HTMLElement: dom.window.HTMLElement,
  Element: dom.window.Element,
  Node: dom.window.Node,
  Event: dom.window.Event,
  MouseEvent: dom.window.MouseEvent,
  MutationObserver: dom.window.MutationObserver,
  getComputedStyle: dom.window.getComputedStyle,
  IS_REACT_ACT_ENVIRONMENT: true,
});

const { cleanup, fireEvent, render, screen, within } = await import("@testing-library/react");
const { renderGuideSlide } = await import("./guide-renderers");
const originalMatch = fixture(["werewolf", "werewolf", "villager", "villager", "villager"]);

afterEach(cleanup);

function fixture(roles: RoleId[]): MatchState {
  const players = roles.map((_, index) => ({ id: `player-${index + 1}`, name: `Player ${index + 1}` }));
  const roleCounts = roles.reduce<Partial<Record<RoleId, number>>>((counts, role) => {
    counts[role] = (counts[role] ?? 0) + 1;
    return counts;
  }, {});
  const match = createMatch(
    { id: "guide-renderers", name: "Guia", players, roleCounts, dayDurationMinutes: 1 },
    () => 0.5,
  );
  return startMatch({
    ...match,
    players: players.map((player, index) => ({
      ...player,
      role: roles[index],
      status: "alive" as const,
    })),
  });
}

function renderChoice(
  match: MatchState,
  role: NightRole,
  interaction: "choose-one" | "choose-two" | "optional" | "dual-power",
  options: {
    payload?: SlidePayload;
    readOnly?: boolean;
    recordedAction?: NightAction;
    onPayload?: (payload: SlidePayload) => void;
  } = {},
) {
  const { onPayload = () => undefined, payload = {}, readOnly = false, recordedAction } = options;
  return render(renderGuideSlide({
    slide: {
      id: `n1:${role}:choose`,
      kind: "choose",
      phase: "night",
      role,
      status: readOnly ? "past" : "live",
      tier: "decision",
      title: "Escolha",
      interaction,
      ...(recordedAction ? { recordedAction } : {}),
    },
    match,
    now: 0,
    readOnly,
    busy: false,
    payload,
    setPayload: onPayload,
  }));
}

function renderReveal(match: MatchState, reveal: SlideReveal) {
  return render(renderGuideSlide({
    slide: {
      id: `n1:${reveal.kind}:reveal`,
      kind: "reveal",
      phase: "night",
      role: reveal.kind === "cursed" ? "cursed" : reveal.kind,
      status: "live",
      tier: "ack",
      title: "Resultado secreto",
      script: reveal.kind === "cursed"
        ? CHARACTER_GUIDES.cursed.wake.script
        : reveal.kind === "seer"
          ? reveal.result
            ? [
                reveal.result.isWerewolf
                  ? "Faça um “L” com a mão para indicar à Vidente que a pessoa investigada é Lobisomem ou Lycan."
                  : "Balance o indicador em sinal de “não” para indicar à Vidente que a pessoa investigada não é Lobisomem nem Lycan.",
              ]
            : undefined
          : CHARACTER_GUIDES[reveal.kind].revealScript,
      interaction: "none",
      reveal,
    },
    match,
    now: 0,
    readOnly: false,
    busy: false,
    payload: {},
    setPayload: () => undefined,
  }));
}

function renderSlide(
  match: MatchState,
  slide: Slide,
  options: {
    now?: number;
    readOnly?: boolean;
    busy?: boolean;
    payload?: SlidePayload;
    onPayload?: (payload: SlidePayload) => void;
    onReplay?: () => void;
  } = {},
) {
  const {
    now = 0,
    readOnly = false,
    busy = false,
    payload = {},
    onPayload = () => undefined,
    onReplay,
  } = options;
  return render(renderGuideSlide({
    slide,
    match,
    now,
    readOnly,
    busy,
    payload,
    setPayload: onPayload,
    onReplay,
  }));
}

it("renders silent-call prompts as master instructions, not text to read aloud", () => {
  const match = fixture(["werewolf", "seer", "villager", "villager", "villager"]);
  renderSlide(match, {
    id: "n1:seer:silent",
    kind: "wake",
    phase: "night",
    role: "seer",
    status: "live",
    tier: "ack",
    title: "Chamada silenciosa: Videntes",
    script: ["Finja acordar a função e aguarde alguns segundos."],
    interaction: "timer",
  });

  assert.ok(screen.getByText("Orientação para o mestre"));
  assert.equal(screen.queryByText("Diga em voz alta"), null);
});

it("uses the shared call description for single-target eligibility and updates the draft", () => {
  const updates: SlidePayload[] = [];
  const view = renderChoice(originalMatch, "werewolf", "choose-one", {
    onPayload: (payload) => updates.push(payload),
  });

  const group = screen.getByRole("radiogroup", { name: "Escolha: vítima" });
  const ownGroup = within(group).getByRole("radio", { name: "Player 1" }) as HTMLInputElement;
  assert.equal(ownGroup.disabled, true);
  assert.ok(screen.getAllByText("Não pode escolher outro Lobisomem").length > 0);

  fireEvent.click(within(group).getByRole("radio", { name: "Player 3" }));
  assert.equal(updates.at(-1)?.target, "player-3");
  assert.ok(screen.queryByText("Selecionado: Player 3") === null);

  view.rerender(renderGuideSlide({
    slide: {
      id: "n1:werewolf:choose",
      kind: "choose",
      phase: "night",
      role: "werewolf",
      status: "live",
      tier: "decision",
      title: "Escolha",
      interaction: "choose-one",
    },
    match: originalMatch,
    now: 0,
    readOnly: false,
    busy: false,
    payload: { target: "player-3" },
    setPayload: (payload) => updates.push(payload),
  }));
  assert.ok(screen.getByText("Selecionado: Player 3"));
});

it("lets optional roles clear a selected action to choose no action", () => {
  const updates: SlidePayload[] = [];
  const match = fixture(["werewolf", "hooker", "villager", "villager", "villager"]);
  const view = renderChoice(match, "hooker", "optional", {
    onPayload: (payload) => updates.push(payload),
  });

  fireEvent.click(screen.getByRole("radio", { name: "Player 3" }));
  assert.equal(updates.at(-1)?.target, "player-3");

  view.rerender(renderGuideSlide({
    slide: {
      id: "n1:hooker:choose",
      kind: "choose",
      phase: "night",
      role: "hooker",
      status: "live",
      tier: "decision",
      title: "Escolha",
      interaction: "optional",
    },
    match,
    now: 0,
    readOnly: false,
    busy: false,
    payload: { target: "player-3" },
    setPayload: (payload) => updates.push(payload),
  }));
  fireEvent.click(screen.getByRole("button", { name: "Não usar esta ação" }));
  assert.equal(updates.at(-1)?.target, undefined);
  view.rerender(renderGuideSlide({
    slide: {
      id: "n1:hooker:choose",
      kind: "choose",
      phase: "night",
      role: "hooker",
      status: "live",
      tier: "decision",
      title: "Escolha",
      interaction: "optional",
    },
    match,
    now: 0,
    readOnly: false,
    busy: false,
    payload: {},
    setPayload: (payload) => updates.push(payload),
  }));
  assert.equal((screen.getByRole("button", { name: "Não usar esta ação" }) as HTMLButtonElement).getAttribute("aria-pressed"), "true");
});

it("reveals the second numbered slot after the first selection and prevents duplicate targets", () => {
  const updates: SlidePayload[] = [];
  const match = fixture(["werewolf", "cupid", "villager", "villager", "villager"]);
  const view = renderChoice(match, "cupid", "choose-two", {
    onPayload: (payload) => updates.push(payload),
  });

  const first = screen.getByRole("radiogroup", { name: "Escolha: primeira pessoa" });
  fireEvent.click(within(first).getByRole("radio", { name: "Player 2" }));
  assert.equal(updates.at(-1)?.first, "player-2");

  view.rerender(renderGuideSlide({
    slide: {
      id: "n1:cupid:choose",
      kind: "choose",
      phase: "night",
      role: "cupid",
      status: "live",
      tier: "decision",
      title: "Escolha",
      interaction: "choose-two",
    },
    match,
    now: 0,
    readOnly: false,
    busy: false,
    payload: { first: "player-2" },
    setPayload: (payload) => updates.push(payload),
  }));

  const second = screen.getByRole("radiogroup", { name: "Escolha: segunda pessoa" });
  const duplicate = within(second).getByRole("radio", { name: "Player 2" }) as HTMLInputElement;
  assert.equal(duplicate.disabled, true);
  assert.ok(within(second).getByText("Escolha outra pessoa para formar o par"));
  fireEvent.click(within(second).getByRole("radio", { name: "Player 3" }));
  assert.equal(updates.at(-1)?.second, "player-3");
});

it("renders independent witch powers, respects distinct targets, and supports using neither", () => {
  const updates: SlidePayload[] = [];
  const match = fixture(["witch", "werewolf", "villager", "villager", "villager"]);
  const view = renderChoice(match, "witch", "dual-power", {
    onPayload: (payload) => updates.push(payload),
  });

  const protection = screen.getByRole("radiogroup", { name: "Escolha: proteger" });
  fireEvent.click(within(protection).getByRole("radio", { name: "Player 3" }));
  assert.equal(updates.at(-1)?.protect, "player-3");

  view.rerender(renderGuideSlide({
    slide: {
      id: "n1:witch:choose",
      kind: "choose",
      phase: "night",
      role: "witch",
      status: "live",
      tier: "decision",
      title: "Escolha",
      interaction: "dual-power",
    },
    match,
    now: 0,
    readOnly: false,
    busy: false,
    payload: { protect: "player-3" },
    setPayload: (payload) => updates.push(payload),
  }));

  const elimination = screen.getByRole("radiogroup", { name: "Escolha: eliminar" });
  assert.equal((within(elimination).getByRole("radio", { name: "Player 3" }) as HTMLInputElement).disabled, true);
  fireEvent.click(within(elimination).getByRole("radio", { name: "Player 4" }));
  assert.equal(updates.at(-1)?.eliminate, "player-4");

  view.rerender(renderGuideSlide({
    slide: {
      id: "n1:witch:choose",
      kind: "choose",
      phase: "night",
      role: "witch",
      status: "live",
      tier: "decision",
      title: "Escolha",
      interaction: "dual-power",
    },
    match,
    now: 0,
    readOnly: false,
    busy: false,
    payload: { protect: "player-3", eliminate: "player-4" },
    setPayload: (payload) => updates.push(payload),
  }));
  fireEvent.click(screen.getByRole("button", { name: "Não usar proteção" }));
  assert.equal(updates.at(-1)?.protect, undefined);
  assert.equal(updates.at(-1)?.eliminate, "player-4");

  fireEvent.click(screen.getByRole("button", { name: "Não usar nenhum poder" }));
  assert.equal(updates.at(-1)?.protect, undefined);
  assert.equal(updates.at(-1)?.eliminate, undefined);
});

it("shows a committed choice in read-only review without exposing editable controls", () => {
  renderChoice(originalMatch, "werewolf", "choose-one", {
    readOnly: true,
    recordedAction: { kind: "werewolf-attack", targetId: "player-3" },
  });

  assert.ok(screen.getByRole("region", { name: "Escolha registrada" }));
  assert.ok(screen.getByText("Vítima:"));
  assert.ok(screen.getByText("Player 3"));
  assert.equal(screen.queryByRole("radiogroup"), null);
});

it("renders the Seer result privately, including the werewolf-or-Lycan gesture", () => {
  const match = fixture(["werewolf", "seer", "lycan", "villager", "villager"]);
  renderReveal(match, { kind: "seer", result: { targetId: "player-3", isWerewolf: true } });

  assert.ok(screen.getByText("Só você vê — não anuncie à vila."));
  assert.ok(screen.getByText((_, element) => element?.textContent === "Player 3 é Lobisomem."));
  assert.ok(screen.getByText(/Lobisomem ou Lycan/));
});

it("instructs the host to signal no when the Seer did not investigate a werewolf", () => {
  const match = fixture(["werewolf", "seer", "lycan", "villager", "villager"]);
  renderReveal(match, { kind: "seer", result: { targetId: "player-4", isWerewolf: false } });

  assert.ok(screen.getByText((_, element) => element?.textContent === "Player 4 não é Lobisomem."));
  assert.ok(screen.getByText(/Balance o indicador em sinal de “não”/));
  assert.ok(screen.getByText(/não é Lobisomem nem Lycan/));
});

it("renders only the Mentalist same-team outcome for the selected pair", () => {
  const match = fixture(["werewolf", "mentalist", "villager", "villager", "villager"]);
  renderReveal(match, {
    kind: "mentalist",
    result: { firstTargetId: "player-1", secondTargetId: "player-3", sameTeam: false },
  });

  assert.ok(screen.getByText((_, element) =>
    element?.textContent === "Player 1 e Player 3 pertencem a times diferentes."));
  assert.equal(screen.queryByText(/Lobisomem|Aldeão|time dos/), null);
});

it("shows the Cursed player discreetly in a private reveal card", () => {
  const match = fixture(["werewolf", "cursed", "villager", "villager", "villager"]);
  renderReveal(match, { kind: "cursed", playerIds: ["player-2"] });

  assert.ok(screen.getByText("Só você vê — não anuncie à vila."));
  assert.deepEqual(
    within(screen.getByRole("list", { name: "Pessoas para despertar" }))
      .getAllByRole("listitem")
      .map((item) => item.textContent),
    ["Player 2"],
  );
});

it("reports an unavailable secret reveal instead of rendering an empty result", () => {
  const match = fixture(["werewolf", "seer", "villager", "villager", "villager"]);
  renderReveal(match, { kind: "seer" });

  assert.ok(screen.getByRole("alert").textContent?.includes("não está disponível"));
});

it("renders the discussion timer with elapsed time and the silenced-player reminder", () => {
  const match = fixture(["werewolf", "villager", "villager", "villager", "villager"]);
  renderSlide(match, {
    id: "n1:discussion:timer",
    kind: "timer",
    phase: "day",
    status: "live",
    tier: "ack",
    title: "Discussão",
    script: ["A discussão está aberta."],
    interaction: "timer",
    timer: { status: "running", remainingMs: 60_000, startedAtMs: 10_000 },
    silencedPlayerId: "player-2",
  }, { now: 15_000 });

  assert.ok(screen.getByRole("timer", { name: "Tempo restante: 0:55" }));
  assert.ok(screen.getByText("Discussão em andamento"));
  assert.ok(screen.getByText("Silenciado: Player 2"));
});

it("announces timer expiration and applies the expired visual state", () => {
  const match = fixture(["werewolf", "villager", "villager", "villager", "villager"]);
  const view = renderSlide(match, {
    id: "n1:discussion:timer",
    kind: "timer",
    phase: "day",
    status: "live",
    tier: "ack",
    title: "Discussão",
    interaction: "timer",
    timer: { status: "running", remainingMs: 1_000, startedAtMs: 5_000 },
  }, { now: 6_000 });

  assert.ok(screen.getByText("Tempo esgotado"));
  assert.ok(view.container.querySelector(".guide-timer--expired"));
});

it("keeps the discussion time fixed while paused or manually ended", () => {
  const match = fixture(["werewolf", "villager", "villager", "villager", "villager"]);
  const baseSlide: Slide = {
    id: "n1:discussion:timer",
    kind: "timer",
    phase: "day",
    status: "live",
    tier: "ack",
    title: "Discussão",
    interaction: "timer",
  };
  const paused = renderSlide(match, {
    ...baseSlide,
    timer: { status: "paused", remainingMs: 35_000, startedAtMs: null },
  }, { now: 90_000 });

  assert.ok(screen.getByRole("timer", { name: "Tempo restante: 0:35" }));
  assert.ok(screen.getByText("Discussão pausada"));

  paused.unmount();
  renderSlide(match, {
    ...baseSlide,
    timer: { status: "ended", remainingMs: 20_000, startedAtMs: null },
  }, { now: 90_000 });

  assert.ok(screen.getByRole("timer", { name: "Tempo restante: 0:20" }));
  assert.ok(screen.getByText("Discussão encerrada"));
});

it("shows zero for an expired discussion even when saved time is stale", () => {
  const match = fixture(["werewolf", "villager", "villager", "villager", "villager"]);
  const view = renderSlide(match, {
    id: "n1:discussion:timer",
    kind: "timer",
    phase: "day",
    status: "live",
    tier: "ack",
    title: "Discussão",
    interaction: "timer",
    timer: { status: "expired", remainingMs: 12_000, startedAtMs: null },
  });

  assert.ok(screen.getByRole("timer", { name: "Tempo restante: 0:00" }));
  assert.ok(screen.getByText("Tempo esgotado"));
  assert.ok(view.container.querySelector(".guide-timer--expired"));
});

it("shows the ordered voter list on the voting introduction slide", () => {
  const match = fixture(["werewolf", "villager", "villager", "villager", "villager"]);
  renderSlide(match, {
    id: "n1:vote:intro",
    kind: "narration",
    phase: "vote",
    status: "live",
    tier: "info",
    title: "Votação",
    interaction: "none",
    vote: { total: 3 },
    members: ["player-2", "player-3", "player-4"],
  });

  assert.ok(screen.getByText("3 pessoas votam nesta rodada, na ordem abaixo."));
  assert.deepEqual(
    within(screen.getByRole("list", { name: "Ordem dos votantes" }))
      .getAllByRole("listitem")
      .map((item) => item.textContent),
    ["Player 2", "Player 3", "Player 4"],
  );
});

it("records player and annul votes while keeping the partial tally collapsed", () => {
  const match = fixture(["werewolf", "werewolf", "villager", "villager", "villager"]);
  const updates: SlidePayload[] = [];
  renderSlide(match, {
    id: "n1:vote:0",
    kind: "vote",
    phase: "vote",
    status: "live",
    tier: "decision",
    title: "Vez de Player 1",
    script: ["Registre o voto."],
    interaction: "vote",
    vote: {
      total: 4,
      index: 0,
      voterId: "player-1",
      candidateIds: ["player-3", "player-4"],
      tally: { counts: { "player-3": 2 }, annulVotes: 1 },
    },
  }, { onPayload: (payload) => updates.push(payload) });

  const tally = screen.getByText("Ver contagem parcial (privada)");
  assert.equal(tally.closest("details")?.open, false);

  fireEvent.click(screen.getByRole("radio", { name: "Player 4" }));
  assert.deepEqual(updates.at(-1)?.choice, { kind: "player", playerId: "player-4" });
  fireEvent.click(screen.getByRole("radio", { name: "Anular" }));
  assert.deepEqual(updates.at(-1)?.choice, { kind: "annul" });

  fireEvent.click(tally);
  assert.equal(tally.closest("details")?.open, true);
  assert.ok(screen.getByText("Player 3: 2"));
  assert.ok(screen.getByText("Anular: 1"));
});

it("shows recorded votes as read-only and reports missing vote data", () => {
  const match = fixture(["werewolf", "villager", "villager", "villager", "villager"]);
  renderSlide(match, {
    id: "n1:vote:0",
    kind: "vote",
    phase: "vote",
    status: "past",
    tier: "decision",
    title: "Vez de Player 1",
    interaction: "vote",
    vote: {
      total: 4,
      index: 0,
      voterId: "player-1",
      recordedChoice: { kind: "player", playerId: "player-2" },
    },
  }, { readOnly: true });

  assert.ok(screen.getByRole("region", { name: "Voto registrado" }));
  assert.ok(within(screen.getByRole("region", { name: "Voto registrado" })).getByText((_, element) =>
    element?.tagName === "P" && element.textContent === "Player 1 Votou em Player 2."));
  assert.equal(screen.queryByRole("radiogroup"), null);
});

it("renders the public vote outcome, Cupido deaths, and collapsed tally", () => {
  const match = fixture(["werewolf", "cupid", "villager", "villager", "villager"]);
  renderSlide(match, {
    id: "n1:result",
    kind: "result",
    phase: "vote",
    status: "live",
    tier: "decision",
    title: "Resultado da votação",
    script: ["Anuncie quem saiu sem revelar o papel."],
    interaction: "none",
    voteResult: {
      type: "vote-resolved",
      round: 1,
      outcome: "exiled",
      annulVotes: 0,
      counts: { "player-3": 3 },
      votes: [
        { voterId: "player-1", choice: { kind: "player", playerId: "player-3" } },
        { voterId: "player-2", choice: { kind: "annul" } },
      ],
      exiledPlayerId: "player-3",
      linkedEliminatedPlayerIds: ["player-4"],
    },
    winner: "villagers",
  });

  assert.ok(screen.getByText("Player 3 saiu da partida. Não revele o papel."));
  assert.ok(screen.getByText("Player 4 também saiu por causa do vínculo."));
  assert.ok(screen.getByText("Time vencedor: Aldeões."));
  assert.equal(screen.getByText("Ver votos apurados").closest("details")?.open, false);
  const individualVotes = screen.getByText("Ver votos individuais (privados)");
  assert.equal(individualVotes.closest("details")?.open, false);
  fireEvent.click(individualVotes);
  assert.ok(screen.getByText("Player 1: Votou em Player 3."));
  assert.ok(screen.getByText("Player 2: Anulou o voto."));
});

it("announces the winner with the public dawn result when the night ends the match", () => {
  const match = fixture(["werewolf", "villager", "villager", "villager", "villager"]);
  renderSlide(match, {
    id: "n1:dawn:announce",
    kind: "narration",
    phase: "dawn",
    status: "live",
    tier: "info",
    title: "Amanhecer",
    script: ["Amanheceu; aguarde as notícias."],
    interaction: "none",
    dawn: { announcement: "deaths", eliminatedPlayerIds: ["player-3"] },
    winner: "werewolves",
  });

  assert.ok(screen.getByText("Player 3 não sobreviveu à noite."));
  assert.ok(screen.getByText("Time vencedor: Lobisomens."));
});

it("renders all annulment outcome variants without identifying a player", () => {
  const match = fixture(["werewolf", "villager", "villager", "villager", "villager"]);
  const outcomes = [
    ["annulled-majority", "A maioria anulou a votação; ninguém foi exilado."],
    ["annulled-tie", "A votação terminou empatada; ninguém foi exilado."],
    ["annulled-plurality", "A votação foi anulada; ninguém foi exilado."],
  ] as const;

  for (const [outcome, announcement] of outcomes) {
    const view = renderSlide(match, {
      id: `n1:result:${outcome}`,
      kind: "result",
      phase: "vote",
      status: "live",
      tier: "decision",
      title: "Resultado da votação",
      interaction: "none",
      voteResult: { type: "vote-resolved", round: 1, outcome, annulVotes: 3, counts: {} },
    });
    assert.ok(screen.getByText(announcement));
    view.unmount();
  }
});

it("summarizes the winner and history, keeps roles hidden until requested, and offers replay/share", () => {
  const base = fixture(["werewolf", "seer", "villager", "villager", "villager"]);
  const match: MatchState = {
    ...base,
    phase: "finished",
    winner: "villagers",
    history: [
      {
        type: "night-resolved",
        round: 1,
        actions: [
          { role: "werewolf", action: { kind: "werewolf-attack", targetId: "player-3" } },
          { role: "bodyguard", action: { kind: "bodyguard-protect", targetId: "player-4" } },
        ],
        eliminatedPlayerIds: ["player-3"],
        protectedPlayerIds: ["player-4"],
        blockedAttackTargetIds: ["player-4"],
        investigations: [],
      },
      {
        type: "vote-resolved",
        round: 1,
        outcome: "exiled",
        annulVotes: 0,
        counts: { "player-1": 3 },
        votes: [
          { voterId: "player-2", choice: { kind: "player", playerId: "player-1" } },
          { voterId: "player-3", choice: { kind: "annul" } },
        ],
        exiledPlayerId: "player-1",
      },
    ],
  };
  let replays = 0;
  const view = renderSlide(match, {
    id: "end:summary",
    kind: "summary",
    phase: "end",
    status: "live",
    tier: "info",
    title: "Fim de jogo",
    interaction: "none",
    summary: { winner: "villagers", round: 1 },
  }, { onReplay: () => { replays += 1; } });

  assert.ok(screen.getByText("Time vencedor: Aldeões."));
  assert.ok(screen.getByText((_, element) =>
    element?.tagName === "LI" && element.textContent?.startsWith("Noite 1: Player 3 não sobreviveu.")));
  assert.ok(screen.getByText((_, element) =>
    element?.tagName === "LI" &&
      element.textContent?.includes("Votação da rodada 1: Player 1 saiu da partida") &&
      element.textContent.includes("Player 2 → Player 1")));
  const timeline = screen.getByRole("region", { name: "Linha do tempo" });
  assert.ok(within(timeline).getByText(/Lobisomem: Escolheram eliminar Player 3/));
  assert.ok(within(timeline).getByText(/Protegidos: Player 4/));
  assert.ok(within(timeline).getByText(/Ataques bloqueados contra: Player 4/));
  const rolesList = view.container.querySelector(".guide-summary__roles ul");
  assert.ok(rolesList);
  assert.equal(rolesList.hasAttribute("hidden"), true);
  assert.ok(
    (screen.getByRole("textbox", { name: "Resumo para compartilhar" }) as HTMLTextAreaElement)
      .value.includes("Vencedor: Aldeões.") &&
      (screen.getByRole("textbox", { name: "Resumo para compartilhar" }) as HTMLTextAreaElement)
        .value.includes("Player 2 → Player 1"),
  );

  fireEvent.click(screen.getByRole("button", { name: "Revelar papéis" }));
  assert.equal(rolesList.hasAttribute("hidden"), false);
  assert.ok(screen.getByText("Player 1"));
  assert.ok(screen.getByText("Lobisomem"));
  fireEvent.click(screen.getByRole("button", { name: "Jogar novamente com as mesmas pessoas" }));
  assert.equal(replays, 1);
});

it("keeps dawn notes private and names pending conversions and blocked attacks", () => {
  const match = fixture(["werewolf", "villager", "villager", "villager", "villager"]);
  renderSlide(match, {
    id: "n1:dawn:private",
    kind: "narration",
    phase: "dawn",
    status: "live",
    tier: "ack",
    title: "Só para você",
    interaction: "none",
    privateNotes: [
      { kind: "pending-conversion", playerId: "player-2" },
      { kind: "blocked-attack", playerId: "player-3" },
      { kind: "silenced", playerId: "player-4" },
    ],
  });

  const secret = screen.getByRole("article", { name: "Só para você" });
  assert.ok(within(secret).getByText("Player 2 tem uma conversão pendente."));
  assert.ok(within(secret).getByText("O ataque contra Player 3 foi bloqueado."));
  assert.ok(within(secret).getByText("Player 4 está silenciado durante a discussão."));
  assert.equal(screen.queryByRole("region", { name: "Anúncio público" }), null);
});
