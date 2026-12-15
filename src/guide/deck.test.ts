import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isVotingDecided, startMatch, startNextNight } from "../domain/match-engine";
import { createMatch } from "../domain/match-setup";
import type { MatchPlayer, MatchState, VoteChoice } from "../domain/match";
import { describeNightCall, type NightCallDraft } from "../domain/night-calls";
import { NIGHT_ROLE_ORDER, type NightRole, type RoleId } from "../domain/ruleset-v1";
import { CHARACTER_GUIDES } from "./character-guides";
import { buildDeck, buildGuideDeck, getLiveSlide } from "./deck";
import { GUIDE_SCRIPTS } from "./scripts";
import type { Slide } from "./slide";

function createFixture(roles: RoleId[]): MatchState {
  const players = roles.map((_, index) => ({ id: `player-${index + 1}`, name: `Player ${index + 1}` }));
  const roleCounts = roles.reduce<Partial<Record<RoleId, number>>>((counts, role) => {
    counts[role] = (counts[role] ?? 0) + 1;
    return counts;
  }, {});
  const match = createMatch(
    { id: "match-1", name: "Deck", players, roleCounts, dayDurationMinutes: 1 },
    () => 0.5,
  );
  return {
    ...match,
    players: players.map<MatchPlayer>((player, index) => ({ ...player, role: roles[index], status: "alive" })),
  };
}

const ids = (deck: Slide[]) => deck.map((slide) => slide.id);

const NIGHT_PHASES = ["night", "seer-result", "mentalist-result", "night-resolution"];

function firstAllowedDraft(match: MatchState, role: NightRole): NightCallDraft {
  const draft: NightCallDraft = {};
  for (const slot of describeNightCall(match, role).slots) {
    const taken = new Set(Object.values(draft));
    const option = slot.options.find((candidate) => candidate.allowed && !taken.has(candidate.playerId));
    if (option) draft[slot.id] = option.playerId;
    if (role === "witch") break;
  }
  return draft;
}

function playNight(start: MatchState): MatchState {
  let match = start;
  for (let guard = 0; guard < 100; guard += 1) {
    const slide = getLiveSlide(match, Number.MAX_SAFE_INTEGER);
    if (!slide?.commit || !NIGHT_PHASES.includes(match.phase)) return match;
    const payload = slide.kind === "choose" ? firstAllowedDraft(match, slide.role as NightRole) : undefined;
    match = slide.commit.run(match, payload);
  }
  throw new Error("A noite não terminou.");
}

const exampleRoles: RoleId[] = ["werewolf", "bodyguard", "witch", "seer", "cupid", "villager", "villager"];

describe("night deck", () => {
  it("reproduz exatamente a noite de exemplo (§B.4)", () => {
    const deck = buildDeck(startMatch(createFixture(exampleRoles)));
    assert.deepEqual(ids(deck), [
      "n1:sleep",
      "n1:werewolf:choose",
      "n1:bodyguard:choose",
      "n1:witch:choose",
      "n1:seer:choose",
      "n1:seer:reveal",
      "n1:cupid:choose",
      "n1:recap",
    ]);
    assert.deepEqual(deck[0].script, GUIDE_SCRIPTS.night.sleep);
    assert.equal(deck.find((slide) => slide.id === "n1:werewolf:choose")?.title, CHARACTER_GUIDES.werewolf.input?.prompt);
    assert.deepEqual(
      deck.find((slide) => slide.id === "n1:werewolf:choose")?.script,
      CHARACTER_GUIDES.werewolf.wake.script,
    );
    assert.equal(deck.find((slide) => slide.id === "n1:seer:choose")?.title, CHARACTER_GUIDES.seer.input?.prompt);
    assert.deepEqual(deck.map((slide) => slide.tier), [
      "info", "decision", "decision", "decision", "decision", "ack", "decision", "irreversible",
    ]);
    assert.equal(deck.find((slide) => slide.id === "n1:bodyguard:choose")?.sleepingRole, "werewolf");
    assert.equal(deck[1].sleepingRole, undefined);
    assert.deepEqual(deck.find((slide) => slide.id === "n1:werewolf:choose")?.members, ["player-1"]);
  });

  it("cobre os 10 papéis noturnos com a interação certa", () => {
    const roles: RoleId[] = [...NIGHT_ROLE_ORDER, "werewolf", "villager", "villager"];
    const deck = buildDeck(startMatch(createFixture(roles)));
    const interaction = (role: NightRole) =>
      deck.find((slide) => slide.id === `n1:${role}:choose`)?.interaction;

    assert.deepEqual(
      deck.filter((slide) => slide.kind === "choose").map((slide) => slide.role),
      [...NIGHT_ROLE_ORDER],
    );
    assert.equal(interaction("werewolf"), "choose-one");
    assert.equal(interaction("bodyguard"), "choose-one");
    assert.equal(interaction("seer"), "choose-one");
    assert.equal(interaction("spellcaster"), "choose-one");
    assert.equal(interaction("priest"), "optional");
    assert.equal(interaction("revealer"), "optional");
    assert.equal(interaction("hooker"), "optional");
    assert.equal(interaction("witch"), "dual-power");
    assert.equal(interaction("cupid"), "choose-two");
    assert.equal(interaction("mentalist"), "choose-two");
    assert.ok(deck.some((slide) => slide.id === "n1:seer:reveal"));
    assert.ok(deck.some((slide) => slide.id === "n1:mentalist:reveal"));
    assert.ok(deck.some((slide) => slide.id === "n1:spellcaster:touch"));
    assert.equal(deck.at(-1)?.id, "n1:recap");
  });

  it("mantém ids estáveis entre chamadas e ao longo da noite", () => {
    const start = startMatch(createFixture(exampleRoles));
    assert.deepEqual(ids(buildDeck(start)), ids(buildDeck(start)));

    const afterFirst = start.night && getLiveSlide(start, 99)!.commit!.run(start, { target: "player-6" });
    assert.deepEqual(ids(buildDeck(afterFirst as MatchState)), ids(buildDeck(start)));
  });

  it("marca passado, vivo e futuro e deixa o commit só no slide atual", () => {
    const start = startMatch(createFixture(exampleRoles));
    const live = buildDeck(start).filter((slide) => slide.status === "live");
    assert.deepEqual(ids(live), ["n1:sleep", "n1:werewolf:choose"]);
    assert.deepEqual(buildDeck(start).filter((slide) => slide.commit).map((slide) => slide.id), ["n1:werewolf:choose"]);

    const next = getLiveSlide(start, 99)!.commit!.run(start, { target: "player-2" });
    const deck = buildDeck(next);
    assert.deepEqual(deck.filter((slide) => slide.status === "past").map((slide) => slide.id), [
      "n1:sleep", "n1:werewolf:choose",
    ]);
    assert.deepEqual(ids(deck.filter((slide) => slide.status === "live")), ["n1:bodyguard:choose"]);
    assert.deepEqual(deck.find((slide) => slide.id === "n1:werewolf:choose")?.recordedAction, {
      kind: "werewolf-attack",
      targetId: "player-2",
    });
    assert.ok(deck.filter((slide) => slide.status !== "live").every((slide) => !slide.commit));
  });

  it("limita o cursor local aos slides vivos", () => {
    const start = startMatch(createFixture(exampleRoles));
    assert.equal(getLiveSlide(start)?.id, "n1:sleep");
    assert.equal(getLiveSlide(start, 1)?.id, "n1:werewolf:choose");
    assert.equal(getLiveSlide(start, 50)?.id, "n1:werewolf:choose");
    assert.equal(getLiveSlide(start, -3)?.id, "n1:sleep");
  });

  it("recusa um commit fora do ponto esperado", () => {
    const start = startMatch(createFixture(exampleRoles));
    const commit = getLiveSlide(start, 99)!.commit!;
    const next = commit.run(start, { target: "player-2" });
    assert.throws(() => commit.run(next, { target: "player-2" }), /mudou/);
  });

  it("passa os rótulos e a consequência para a confirmação", () => {
    const start = startMatch(createFixture(exampleRoles));
    const { confirm } = getLiveSlide(start, 99)!.commit!;
    assert.match(confirm!.summary(start, { target: "player-6" }), /Player 6/);
    assert.equal(confirm!.summary(start, {}), "Nenhuma ação será registrada.");
    assert.ok(confirm!.consequence);
  });

  it("deriva o despertar do Amaldiçoado do estado e o mantém como passado", () => {
    const roles: RoleId[] = ["werewolf", "cursed", "villager", "villager", "villager", "villager"];
    const ready: MatchState = {
      ...createFixture(roles),
      phase: "ready-for-night",
      round: 1,
      players: createFixture(roles).players.map((player) =>
        player.role === "cursed" ? { ...player, pendingCursedConversion: true as const } : player,
      ),
    };
    const night = startNextNight(ready);

    const deck = buildDeck(night);
    assert.deepEqual(ids(deck).slice(0, 3), ["n2:sleep", "n2:cursed:awaken", "n2:werewolf:choose"]);
    assert.deepEqual(deck[1].reveal, { kind: "cursed", playerIds: ["player-2"] });
    assert.equal(getLiveSlide(night, 99)?.id, "n2:cursed:awaken");

    const awakened = getLiveSlide(night, 99)!.commit!.run(night);
    const after = buildDeck(awakened);
    assert.deepEqual(ids(after), ids(deck));
    assert.equal(after[1].status, "past");
    assert.equal(after[2].status, "live");
    assert.deepEqual(after[2].members, ["player-1", "player-2"]);
  });

  it("usa um slide único para papel sem vivos e para poder esgotado", () => {
    const roles: RoleId[] = ["werewolf", "priest", "seer", "villager", "villager", "villager"];
    const fixture = createFixture(roles);
    const noLiving = startMatch({
      ...fixture,
      players: fixture.players.map((player) => (player.role === "seer" ? { ...player, status: "dead" as const } : player)),
    });
    const exhausted = startMatch({ ...fixture, priestProtectionUsed: true });

    const noLivingDeck = buildDeck(noLiving);
    assert.deepEqual(ids(noLivingDeck).filter((id) => id.includes(":seer:")), ["n1:seer:silent"]);
    assert.equal(noLivingDeck.find((slide) => slide.id === "n1:seer:silent")?.members, undefined);
    assert.equal(noLivingDeck.find((slide) => slide.id === "n1:seer:silent")?.interaction, "timer");
    assert.match(noLivingDeck.find((slide) => slide.id === "n1:seer:silent")?.script?.join(" ") ?? "", /Finja acordar.*Acorde.*escolha/);

    const exhaustedDeck = buildDeck(exhausted);
    assert.deepEqual(ids(exhaustedDeck).filter((id) => id.includes(":priest:")), ["n1:priest:silent"]);
    assert.match(exhaustedDeck.find((slide) => slide.id === "n1:priest:silent")?.script?.join(" ") ?? "", /não tem ações disponíveis/);

    const finished = playNight(exhausted);
    assert.equal(finished.phase !== "night", true);
    assert.equal(finished.night?.actions.some((record) => record.role === "priest"), false);
  });

  it("permite não usar um poder opcional", () => {
    const fixture = createFixture(["werewolf", "hooker", "villager", "villager", "villager", "villager"]);
    const start = startMatch(fixture);
    const afterWerewolf = getLiveSlide(start, 99)!.commit!.run(start, { target: "player-4" });
    const slide = getLiveSlide(afterWerewolf, 99)!;
    assert.equal(slide.id, "n1:hooker:choose");
    assert.equal(slide.interaction, "optional");

    const skipped = slide.commit!.run(afterWerewolf, {});
    assert.equal(skipped.night?.actions.some((record) => record.role === "hooker"), false);
    assert.equal(getLiveSlide(skipped)?.id, "n1:recap");
  });

  it("exige todos os slots de uma escolha dupla e deixa o motor recusar o resto", () => {
    const start = startMatch(createFixture(["werewolf", "cupid", "villager", "villager", "villager"]));
    const afterWerewolf = getLiveSlide(start, 99)!.commit!.run(start, { target: "player-3" });
    const commit = getLiveSlide(afterWerewolf, 99)!.commit!;
    assert.throws(() => commit.run(afterWerewolf, { first: "player-3" }), /Selecione/);
    assert.throws(() => commit.run(afterWerewolf, {}), /precisa registrar/);
  });

  it("percorre Vidente e Mentalista pelos resultados secretos", () => {
    const roles: RoleId[] = ["werewolf", "lycan", "seer", "mentalist", "villager", "villager", "villager"];
    let match = startMatch(createFixture(roles));
    const seen: string[] = [];
    for (let guard = 0; guard < 20; guard += 1) {
      const slide = getLiveSlide(match, 99);
      if (!slide?.commit || match.phase === "dawn") break;
      seen.push(slide.id);
      if (slide.id === "n1:seer:reveal") {
        assert.equal(slide.reveal?.kind, "seer");
        assert.equal(slide.reveal?.kind === "seer" && slide.reveal.result !== undefined, true);
        assert.match(slide.script?.join(" ") ?? "", /“L”.*Lobisomem ou Lycan/);
      }
      if (slide.id === "n1:mentalist:reveal") {
        assert.deepEqual(slide.script, CHARACTER_GUIDES.mentalist.revealScript);
      }
      match = slide.commit.run(match, slide.kind === "choose" ? firstAllowedDraft(match, slide.role as NightRole) : undefined);
    }
    assert.ok(seen.includes("n1:seer:reveal") && seen.includes("n1:mentalist:reveal"));
    assert.equal(match.phase, "dawn");
  });

  it("adapta o gesto secreto da Vidente ao resultado investigado", () => {
    let match = startMatch(createFixture(["werewolf", "seer", "villager", "villager", "villager"]));
    const werewolves = getLiveSlide(match, 99)!;
    match = werewolves.commit!.run(match, { target: "player-3" });

    const seer = getLiveSlide(match, 99)!;
    match = seer.commit!.run(match, { target: "player-4" });

    const reveal = getLiveSlide(match, 99)!;
    assert.equal(reveal.id, "n1:seer:reveal");
    assert.deepEqual(reveal.reveal, {
      kind: "seer",
      result: { targetId: "player-4", isWerewolf: false },
    });
    assert.match(reveal.script?.join(" ") ?? "", /Balance o indicador em sinal de “não”/);
  });

  it("resolve a noite pelo motor e guarda o lembrete do Conjurador", () => {
    const start = startMatch(createFixture(["werewolf", "spellcaster", "villager", "villager", "villager", "villager"]));
    let match = getLiveSlide(start, 99)!.commit!.run(start, { target: "player-3" });
    match = getLiveSlide(match, 99)!.commit!.run(match, { target: "player-4" });

    const deck = buildDeck(match);
    const touch = deck.find((slide) => slide.id === "n1:spellcaster:touch");
    assert.deepEqual(touch?.privateNotes, [{ kind: "spellcaster-touch", playerId: "player-4" }]);
    const recap = getLiveSlide(match, 99)!;
    assert.equal(recap.id, "n1:recap");
    assert.equal(recap.tier, "irreversible");
    assert.equal(recap.recap?.length, 2);
    assert.deepEqual(recap.privateNotes, touch?.privateNotes);

    const dawn = recap.commit!.run(match);
    assert.equal(dawn.phase, "dawn");
    assert.deepEqual(ids(buildDeck(dawn)), ["n1:dawn:announce", "n1:dawn:private"]);
  });
});

const NOW = 1_000;
const dayRoles: RoleId[] = ["werewolf", "villager", "villager", "villager", "villager"];

function toDawn(roles: RoleId[] = dayRoles, alive?: number): MatchState {
  const fixture = createFixture(roles);
  return playNight(startMatch(alive ? withOnlyAlive(fixture, alive) : fixture));
}

function commitOf(match: MatchState) {
  return getLiveSlide(match, Number.MAX_SAFE_INTEGER)!;
}

function toDiscussion(roles?: RoleId[], alive?: number): MatchState {
  const dawn = toDawn(roles, alive);
  return commitOf(dawn).commit!.run(dawn, { nowMs: NOW });
}

function toVoting(roles?: RoleId[], alive?: number): MatchState {
  const discussion = toDiscussion(roles, alive);
  const ended = commitOf(discussion).actions![0].commit.run(discussion, { nowMs: NOW + 1 });
  return commitOf(ended).commit!.run(ended, { random: () => 0.5 });
}

function castVote(match: MatchState, choice: VoteChoice): MatchState {
  return commitOf(match).commit!.run(match, { choice });
}

/** Mantém vivos só os primeiros jogadores, para partidas curtas que terminam logo. */
function withOnlyAlive(match: MatchState, count: number): MatchState {
  return {
    ...match,
    players: match.players.map((player, index) => (index < count ? player : { ...player, status: "dead" as const })),
  };
}

/** Vota em `playerId`, ou no primeiro candidato quando o votante da vez é o próprio alvo. */
function voteFor(match: MatchState, playerId: string): MatchState {
  const candidates = commitOf(match).vote!.candidateIds!;
  return castVote(match, against(candidates.includes(playerId) ? playerId : candidates[0]));
}

const against = (playerId: string): VoteChoice => ({ kind: "player", playerId });

/** Joga só pelos slides até o fim, sempre com a primeira escolha permitida. */
function playToEnd(start: MatchState, observe: (match: MatchState) => void): MatchState {
  let match = start;
  for (let guard = 0; guard < 400; guard += 1) {
    observe(match);
    if (match.phase === "finished") return match;
    const slide = commitOf(match);
    const base = { nowMs: NOW, random: () => 0.5 };
    if (slide.kind === "choose") {
      match = slide.commit!.run(match, firstAllowedDraft(match, slide.role as NightRole));
    } else if (slide.kind === "vote") {
      match = slide.commit!.run(match, { ...base, choice: against(slide.vote!.candidateIds!.at(-1)!) });
    } else if (slide.kind === "timer" && slide.timer?.status === "running") {
      match = slide.actions![0].commit.run(match, base);
    } else {
      match = slide.commit!.run(match, base);
    }
  }
  throw new Error("A partida não terminou.");
}

describe("day deck", () => {
  it("cobre as 10 fases da partida com um slide vivo e, fora do fim, um commit", () => {
    const phases = new Set<string>();
    const observe = (match: MatchState) => {
      phases.add(match.phase);
      const deck = buildDeck(match);
      assert.ok(deck.some((slide) => slide.status === "live"), `sem slide vivo em ${match.phase}`);
      assert.equal(deck.filter((slide) => slide.commit).length, match.phase === "finished" ? 0 : 1, match.phase);
    };

    const roles: RoleId[] = ["werewolf", "seer", "mentalist", "villager", "villager", "villager", "villager"];
    playToEnd(createFixture(roles), observe);
    playToEnd(withOnlyAlive(createFixture(dayRoles), 3), observe);
    assert.deepEqual([...phases].sort(), [
      "dawn", "discussion", "finished", "mentalist-result", "night", "night-resolution",
      "prepared", "ready-for-night", "seer-result", "voting",
    ]);
  });

  it("abre a primeira noite pelo portão da preparação", () => {
    const prepared = createFixture(dayRoles);
    const deck = buildDeck(prepared);
    assert.deepEqual(ids(deck), ["setup:start"]);
    assert.deepEqual(deck[0].script, GUIDE_SCRIPTS.setup.start);
    assert.equal(deck[0].tier, "irreversible");
    assert.equal(deck[0].commit?.expected.phase, "prepared");

    const night = deck[0].commit!.run(prepared);
    assert.equal(night.phase, "night");
    assert.equal(getLiveSlide(night)?.id, "n1:sleep");
    assert.throws(() => deck[0].commit!.run(night), /mudou/);
  });

  it("anuncia o amanhecer e abre a discussão direto quando não há notas", () => {
    const dawn = toDawn();
    const [announce, ...rest] = buildDeck(dawn);
    assert.equal(rest.length, 0);
    assert.equal(announce.id, "n1:dawn:announce");
    assert.equal(announce.dawn?.announcement, "deaths");
    assert.equal(announce.dawn?.eliminatedPlayerIds.length, 1);
    assert.equal(announce.tier, "ack");
    assert.deepEqual(announce.script, GUIDE_SCRIPTS.dawn.announce);

    const discussion = announce.commit!.run(dawn, { nowMs: NOW });
    assert.equal(discussion.phase, "discussion");
    assert.deepEqual(discussion.discussion, { status: "running", remainingMs: 60_000, startedAtMs: NOW });
  });

  it("separa as notas privadas do amanhecer em um slide próprio", () => {
    const start = startMatch(createFixture(["werewolf", "spellcaster", "villager", "villager", "villager", "villager"]));
    const dawn = playNight(start);
    const deck = buildDeck(dawn);

    assert.deepEqual(ids(deck), ["n1:dawn:announce", "n1:dawn:private"]);
    assert.deepEqual(deck.map((slide) => slide.status), ["live", "live"]);
    assert.equal(deck[0].commit, undefined);
    assert.deepEqual(deck[1].script, GUIDE_SCRIPTS.dawn.private);
    assert.equal(deck[1].privateNotes?.[0].kind, "silenced");
    assert.ok(deck[1].commit);
  });

  it("mostra conversão pendente e ataque bloqueado como notas privadas", () => {
    const roles: RoleId[] = ["werewolf", "bodyguard", "villager", "villager", "villager"];
    const start = startMatch(createFixture(roles));
    const afterAttack = commitOf(start).commit!.run(start, { target: "player-3" });
    const afterGuard = commitOf(afterAttack).commit!.run(afterAttack, { target: "player-3" });
    const dawn = playNight(afterGuard);

    const notes = buildDeck(dawn).find((slide) => slide.id === "n1:dawn:private")?.privateNotes;
    assert.deepEqual(notes, [{ kind: "blocked-attack", playerId: "player-3" }]);
    assert.equal(buildDeck(dawn)[0].dawn?.announcement, "no-deaths");

    const cursedRoles: RoleId[] = ["werewolf", "cursed", "villager", "villager", "villager"];
    const cursedStart = startMatch(createFixture(cursedRoles));
    const attacked = commitOf(cursedStart).commit!.run(cursedStart, { target: "player-2" });
    const cursedDawn = playNight(attacked);
    assert.deepEqual(
      buildDeck(cursedDawn).find((slide) => slide.id === "n1:dawn:private")?.privateNotes,
      [{ kind: "pending-conversion", playerId: "player-2" }],
    );
  });

  it("alterna pausar, retomar, encerrar e iniciar a votação conforme o relógio", () => {
    const discussion = toDiscussion();
    const running = commitOf(discussion);
    assert.equal(running.id, "n1:discussion:timer");
    assert.equal(running.timer?.status, "running");
    assert.deepEqual(running.actions?.map((action) => action.id), ["end-discussion"]);
    assert.equal(running.actions?.[0].tier, "irreversible");

    const paused = running.commit!.run(discussion, { nowMs: NOW + 5_000 });
    assert.equal(commitOf(paused).timer?.status, "paused");
    assert.equal(commitOf(paused).timer?.remainingMs, 55_000);
    assert.throws(() => running.commit!.run(paused, { nowMs: NOW + 6_000 }), /mudou/);

    const resumed = commitOf(paused).commit!.run(paused, { nowMs: NOW + 6_000 });
    assert.equal(commitOf(resumed).timer?.status, "running");

    const ended = running.actions![0].commit.run(resumed, { nowMs: NOW + 7_000 });
    const over = commitOf(ended);
    assert.equal(over.timer?.status, "ended");
    assert.deepEqual(over.actions?.map((action) => action.id), ["skip-voting"]);
    assert.equal(getLiveSlide(over.commit!.run(ended, { random: () => 0.5 }))?.id, "n1:vote:intro");
  });

  it("pula a votação direto para a noite seguinte", () => {
    const discussion = toDiscussion();
    const ended = commitOf(discussion).actions![0].commit.run(discussion, { nowMs: NOW });
    const skip = commitOf(ended).actions![0];
    assert.ok(skip.commit.confirm?.consequence);
    const night = skip.commit.run(ended);
    assert.equal(night.phase, "night");
    assert.equal(night.round, 2);
    assert.equal(getLiveSlide(night)?.id, "n2:sleep");
  });

  it("mostra o jogador silenciado no dia seguinte", () => {
    const dawn = playNight(startMatch(createFixture(["werewolf", "spellcaster", "villager", "villager", "villager", "villager"])));
    const discussion = commitOf(dawn).commit!.run(dawn, { nowMs: NOW });
    assert.ok(commitOf(discussion).silencedPlayerId);
  });

  it("gera um slide por votante e registra cada voto pelo motor", () => {
    const voting = toVoting();
    const order = voting.voting!.order;
    const deck = buildDeck(voting);
    assert.deepEqual(ids(deck), [
      "n1:vote:intro",
      ...order.map((_, index) => `n1:vote:${index}`),
      "n1:vote:decided",
    ]);
    assert.deepEqual(ids(deck.filter((slide) => slide.status === "live")), ["n1:vote:intro", "n1:vote:0"]);
    assert.equal(deck[0].members?.length, order.length);
    assert.equal(deck[1].vote?.voterId, order[0]);
    assert.equal(deck[1].vote?.candidateIds?.includes(order[0]), false);
    assert.equal(deck[1].commit?.confirm?.summary(voting, { choice: against("player-2") }).includes("vota em"), true);
    assert.equal(deck[1].commit?.confirm?.summary(voting, { choice: { kind: "annul" } }).includes("anula"), true);
    assert.throws(() => deck[1].commit!.run(voting, {}), /Escolha um voto/);

    const next = voteFor(voting, "player-1");
    const after = buildDeck(next);
    assert.deepEqual(ids(after), ids(deck));
    assert.equal(after[1].status, "past");
    assert.deepEqual(after[1].vote?.recordedChoice?.kind, "player");
    assert.equal(commitOf(next).id, "n1:vote:1");
    assert.equal(Object.values(commitOf(next).vote!.tally!.counts).reduce((sum, count) => sum + count, 0), 1);
    assert.throws(() => deck[1].commit!.run(next, { choice: { kind: "annul" } }), /mudou/);
  });

  it("encerra a votação antecipadamente quando o motor decide", () => {
    let match = toVoting();
    const total = match.voting!.order.length;
    while (!isVotingDecided(match)) match = castVote(match, { kind: "annul" });
    assert.ok(match.voting!.votes.length < total);

    const deck = buildDeck(match);
    const decided = commitOf(match);
    assert.equal(decided.id, "n1:vote:decided");
    assert.equal(decided.vote?.remaining, total - match.voting!.votes.length);
    assert.equal(deck.at(-1)?.id, decided.id);
    assert.equal(ids(deck).length, match.voting!.votes.length + 2);

    const result = decided.commit!.run(match);
    assert.equal(result.phase === "ready-for-night" || result.phase === "finished", true);
  });

  it("apura a votação depois do último voto e vai para o resultado", () => {
    let match = toVoting(dayRoles, 4);
    const living = match.players.filter((player) => player.status === "alive").map((player) => player.id);
    while (!isVotingDecided(match)) match = voteFor(match, living[1]);
    const decided = commitOf(match);
    assert.equal(decided.id, "n1:vote:decided");

    const resolved = decided.commit!.run(match);
    if (resolved.phase === "ready-for-night") {
      const result = commitOf(resolved);
      assert.equal(result.id, "n1:result");
      assert.equal(result.voteResult?.round, 1);
      assert.equal(result.tier, "decision");
      const night = result.commit!.run(resolved);
      assert.equal(night.round, 2);
      assert.equal(getLiveSlide(night)?.id, "n2:sleep");
    } else {
      assert.equal(resolved.phase, "finished");
    }
  });

  it("encerra após a noite com a notícia das mortes e o resumo", () => {
    const start = startMatch(withOnlyAlive(createFixture(dayRoles), 2));
    const finished = playNight(start);
    assert.equal(finished.phase, "finished");

    const deck = buildDeck(finished);
    assert.deepEqual(ids(deck), ["n1:dawn:announce", "end:summary"]);
    assert.ok(deck.every((slide) => slide.status === "live" && !slide.commit));
    assert.deepEqual(deck[1].summary, { round: 1, winner: "werewolves" });
    assert.equal(deck[0].winner, "werewolves");
    assert.equal(getLiveSlide(finished, 0)?.id, "n1:dawn:announce");
    assert.equal(getLiveSlide(finished, 9)?.id, "end:summary");
  });

  it("encerra após o exílio com o resultado e o resumo", () => {
    let match = toVoting(dayRoles, 4);
    while (match.phase === "voting") {
      const slide = commitOf(match);
      match = slide.id === "n1:vote:decided" ? slide.commit!.run(match) : voteFor(match, "player-1");
    }
    assert.equal(match.phase, "finished");

    const deck = buildDeck(match);
    assert.deepEqual(ids(deck), ["n1:result", "end:summary"]);
    assert.equal(deck[0].voteResult?.exiledPlayerId, "player-1");
    assert.equal(deck[0].tier, "info");
    assert.equal(deck[0].winner, "villagers");
    assert.deepEqual(deck[1].summary, { round: 1, winner: "villagers" });
  });
});

describe("guide deck", () => {
  it("mantém o deck normal e cai no slide de recuperação quando não há slide vivo", () => {
    const night = startMatch(createFixture(exampleRoles));
    assert.deepEqual(ids(buildGuideDeck(night)), ids(buildDeck(night)));

    const stuck = { ...night, night: { ...night.night!, nextCallIndex: 99 } };
    assert.equal(buildDeck(stuck).some((slide) => slide.status === "live"), false);
    const deck = buildGuideDeck(stuck);
    assert.deepEqual(deck.map((slide) => [slide.id, slide.kind, slide.status]), [["recover:night", "recover", "live"]]);
    assert.equal(deck[0].commit, undefined);
  });

  it("recupera também quando o construtor do deck lança", () => {
    const night = startMatch(createFixture(exampleRoles));
    const broken = { ...night, night: { ...night.night!, schedule: ["desconhecido" as NightRole] } };
    assert.throws(() => buildDeck(broken));
    assert.equal(buildGuideDeck(broken)[0].kind, "recover");
  });
});
