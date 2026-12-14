/**
 * Jogador headless usado só pelos testes de paridade, fuzz e retomada (P2-11).
 * Duas implementações tomam as mesmas decisões: uma só pelos slides
 * (`getLiveSlide` + `commit.run`) e outra direto pelo motor.
 */
import type { MatchState, NightAction, VoteChoice } from "../domain/match";
import {
  awakenCursed,
  continueAfterMentalistResult,
  continueAfterSeerResult,
  endDiscussion,
  isVotingDecided,
  pauseDiscussion,
  recordVote,
  resolveNight,
  resolveVoting,
  resumeDiscussion,
  skipVoting,
  startDiscussion,
  startMatch,
  startNextNight,
  startVoting,
  submitNightCall,
  updateDiscussionClock,
} from "../domain/match-engine";
import { createMatch, type RandomSource } from "../domain/match-setup";
import { describeNightCall, type NightCallDraft, type NightCallSlot } from "../domain/night-calls";
import type { NightRole, RoleId } from "../domain/ruleset-v1";
import { buildDeck, getLiveSlide } from "./deck";
import type { Slide, SlidePayload } from "./slide";

const LAST_SLIDE = Number.MAX_SAFE_INTEGER;
const RESUME_AT_MS = 5_000_000;
const MAX_STEPS = 5_000;

function hashSeed(text: string): number {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 16777619);
  }
  return hash >>> 0;
}

/** Fonte pseudoaleatória determinística (mulberry32) derivada de um texto. */
export function createRng(seed: string): RandomSource {
  let state = hashSeed(seed);
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rand: RandomSource, values: readonly T[]): T {
  return values[Math.min(values.length - 1, Math.floor(rand() * values.length))];
}

export type DiscussionMove =
  | { kind: "pause" | "resume" | "end" | "tick"; nowMs: number }
  | { kind: "start-voting" | "skip-voting" };

/** Decisões sem estado: dependem só da semente e do estado, então os dois jogadores coincidem. */
export interface Decisions {
  night: (match: MatchState, role: NightRole) => NightCallDraft;
  vote: (match: MatchState, voterId: string) => VoteChoice;
  discussion: (match: MatchState) => DiscussionMove;
  order: (match: MatchState) => RandomSource;
  startedAt: (match: MatchState) => number;
}

function allowedIds(slot: NightCallSlot): string[] {
  return slot.options.filter((option) => option.allowed).map((option) => option.playerId);
}

export function createDecisions(seed: string): Decisions {
  const rng = (key: string) => createRng(`${seed}|${key}`);

  return {
    night(match, role) {
      const rand = rng(`n${match.round}:${role}`);
      const description = describeNightCall(match, role);
      if (description.optional && rand() < 0.25) return {};

      const draft: NightCallDraft = {};
      for (const { id } of description.slots) {
        const slot = describeNightCall(match, role, draft).slots.find((candidate) => candidate.id === id)!;
        const allowed = slot.exhausted ? [] : allowedIds(slot);
        if (role === "witch") {
          if (allowed.length > 0 && rand() < 0.6) draft[id] = pick(rand, allowed);
        } else if (allowed.length > 0) {
          draft[id] = pick(rand, allowed);
        } else if (!description.optional) {
          throw new Error(`Noite ${match.round}: ${role} ficou sem alvo válido.`);
        }
      }
      return draft;
    },

    vote(match, voterId) {
      const rand = rng(`n${match.round}:vote:${voterId}`);
      const candidates = match.players
        .filter((player) => player.status === "alive" && player.id !== voterId)
        .map((player) => player.id)
        .sort();
      if (candidates.length === 0 || rand() < 0.15) return { kind: "annul" };
      return { kind: "player", playerId: pick(rand, candidates) };
    },

    discussion(match) {
      const discussion = match.discussion!;
      const rand = rng(`n${match.round}:discussion`);
      const plan = { pause: rand() < 0.3, expire: rand() < 0.5, skip: rand() < 0.1 };

      if (discussion.status === "ended" || discussion.status === "expired") {
        return { kind: plan.skip ? "skip-voting" : "start-voting" };
      }
      if (discussion.status === "paused") return { kind: "resume", nowMs: RESUME_AT_MS };

      const startedAt = discussion.startedAtMs!;
      const full = match.dayDurationMinutes * 60_000;
      if (plan.pause && discussion.remainingMs === full) return { kind: "pause", nowMs: startedAt + 1_000 };
      if (plan.expire) return { kind: "tick", nowMs: startedAt + discussion.remainingMs };
      return { kind: "end", nowMs: startedAt + 500 };
    },

    order: (match) => rng(`n${match.round}:order`),
    startedAt: (match) => match.round * 1_000,
  };
}

function toAction(role: NightRole, draft: NightCallDraft): NightAction | undefined {
  if (Object.values(draft).every((value) => value === undefined)) return undefined;
  const target = draft.target as string;
  switch (role) {
    case "werewolf":
      return { kind: "werewolf-attack", targetId: target };
    case "bodyguard":
      return { kind: "bodyguard-protect", targetId: target };
    case "priest":
      return { kind: "priest-protect", targetId: target };
    case "seer":
      return { kind: "seer-investigate", targetId: target };
    case "revealer":
      return { kind: "revealer-denounce", targetId: target };
    case "spellcaster":
      return { kind: "spellcaster-silence", targetId: target };
    case "hooker":
      return { kind: "hooker-sleep", targetId: target };
    case "cupid":
      return { kind: "cupid-link", firstTargetId: draft.first as string, secondTargetId: draft.second as string };
    case "mentalist":
      return {
        kind: "mentalist-compare",
        firstTargetId: draft.first as string,
        secondTargetId: draft.second as string,
      };
    case "witch":
      return {
        kind: "witch",
        ...(draft.protect !== undefined ? { protectTargetId: draft.protect } : {}),
        ...(draft.eliminate !== undefined ? { eliminateTargetId: draft.eliminate } : {}),
      };
  }
}

function isSilentCall(match: MatchState, role: NightRole): boolean {
  const description = describeNightCall(match, role);
  return description.livingPlayerIds.length === 0 || description.slots.every((slot) => slot.exhausted);
}

function liveSlideWithCommit(match: MatchState): Slide {
  const slide = getLiveSlide(match, LAST_SLIDE);
  if (!slide?.commit) throw new Error(`Sem slide com commit na fase ${match.phase}.`);
  return slide;
}

/** Avança um passo usando só os slides; devolve o estado seguinte. */
export function stepBySlides(match: MatchState, decisions: Decisions): MatchState {
  const base: SlidePayload = { nowMs: decisions.startedAt(match), random: decisions.order(match) };

  if (match.phase === "discussion") {
    const move = decisions.discussion(match);
    if (move.kind === "tick") return updateDiscussionClock(match, move.nowMs);
    const slide = liveSlideWithCommit(match);
    const payload = { ...base, ..."nowMs" in move ? { nowMs: move.nowMs } : {} };
    if (move.kind === "end" || move.kind === "skip-voting") {
      const action = slide.actions?.find(({ id }) => id === (move.kind === "end" ? "end-discussion" : "skip-voting"));
      if (!action) throw new Error(`O slide da discussão não oferece ${move.kind}.`);
      return action.commit.run(match, payload);
    }
    return slide.commit!.run(match, payload);
  }

  const slide = liveSlideWithCommit(match);
  if (slide.kind === "choose") {
    return slide.commit!.run(match, decisions.night(match, slide.role as NightRole));
  }
  if (slide.kind === "vote") {
    const voterId = match.voting!.order[match.voting!.nextVoterIndex];
    const offered = [...(slide.vote?.candidateIds ?? [])].sort();
    const expected = match.players
      .filter((player) => player.status === "alive" && player.id !== voterId)
      .map((player) => player.id)
      .sort();
    if (slide.vote?.voterId !== voterId || offered.join() !== expected.join()) {
      throw new Error("O slide de voto oferece votante ou candidatos inesperados.");
    }
    return slide.commit!.run(match, { ...base, choice: decisions.vote(match, voterId) });
  }
  return slide.commit!.run(match, base);
}

/** Avança um passo chamando o motor diretamente, com as mesmas decisões. */
export function stepByEngine(match: MatchState, decisions: Decisions): MatchState {
  switch (match.phase) {
    case "prepared":
      return startMatch(match);
    case "night": {
      const night = match.night!;
      if (night.awakeningRequired) return awakenCursed(match);
      const role = night.schedule[night.nextCallIndex];
      const draft = isSilentCall(match, role) ? {} : decisions.night(match, role);
      return submitNightCall(match, role, toAction(role, draft));
    }
    case "seer-result":
      return continueAfterSeerResult(match);
    case "mentalist-result":
      return continueAfterMentalistResult(match);
    case "night-resolution":
      return resolveNight(match).match;
    case "dawn":
      return startDiscussion(match, decisions.startedAt(match));
    case "discussion": {
      const move = decisions.discussion(match);
      switch (move.kind) {
        case "pause":
          return pauseDiscussion(match, move.nowMs);
        case "resume":
          return resumeDiscussion(match, move.nowMs);
        case "end":
          return endDiscussion(match, move.nowMs);
        case "tick":
          return updateDiscussionClock(match, move.nowMs);
        case "start-voting":
          return startVoting(match, decisions.order(match));
        case "skip-voting":
          return skipVoting(match);
      }
      break;
    }
    case "voting": {
      if (isVotingDecided(match)) return resolveVoting(match).match;
      const voterId = match.voting!.order[match.voting!.nextVoterIndex];
      return recordVote(match, voterId, decisions.vote(match, voterId));
    }
    case "ready-for-night":
      return startNextNight(match);
    case "finished":
      throw new Error("A partida já terminou.");
  }
}

export interface PlayOptions {
  /** Chamado com o estado inicial e com cada estado em que os dois jogadores coincidem. */
  onState?: (match: MatchState, step: number) => void | Promise<void>;
  /** Joga só pelos slides, sem comparar com o motor. */
  slidesOnly?: boolean;
}

/** Joga a partida inteira pelos dois caminhos em sincronia e devolve o estado final. */
export async function playMatch(start: MatchState, seed: string, options: PlayOptions = {}): Promise<MatchState> {
  const decisions = createDecisions(seed);
  let viaSlides = start;
  let viaEngine = start;
  await options.onState?.(start, 0);

  for (let step = 1; step <= MAX_STEPS; step += 1) {
    if (viaSlides.phase === "finished") return viaSlides;
    viaSlides = stepBySlides(viaSlides, decisions);
    if (!options.slidesOnly) {
      viaEngine = stepByEngine(viaEngine, decisions);
      assertSameState(viaSlides, viaEngine, step);
    }
    await options.onState?.(viaSlides, step);
  }
  throw new Error(`A partida não terminou em ${MAX_STEPS} passos.`);
}

function assertSameState(slides: MatchState, engine: MatchState, step: number): void {
  if (JSON.stringify(slides) !== JSON.stringify(engine)) {
    throw new Error(
      `Divergência no passo ${step} (${engine.phase}):\nslides: ${JSON.stringify(slides)}\nmotor: ${JSON.stringify(engine)}`,
    );
  }
}

/** Deck sem ids repetidos e com exatamente um commit fora do fim de jogo. */
export function assertDeckInvariants(match: MatchState): void {
  const deck = buildDeck(match);
  const ids = deck.map((slide) => slide.id);
  if (new Set(ids).size !== ids.length) throw new Error(`Ids de slide repetidos em ${match.phase}.`);
  if (!deck.some((slide) => slide.status === "live")) throw new Error(`Sem slide vivo em ${match.phase}.`);
  const commits = deck.filter((slide) => slide.commit).length;
  if (commits !== (match.phase === "finished" ? 0 : 1)) {
    throw new Error(`${commits} commits em ${match.phase}.`);
  }
}

const SINGLETON_ROLES: RoleId[] = ["cursed", "revealer", "cupid", "hooker", "mentalist", "priest"];
const MULTIPLE_ROLES: RoleId[] = ["bodyguard", "witch", "seer", "lycan", "spellcaster"];

/** Composição e participantes aleatórios, mas válidos, derivados da semente. */
export function createFuzzMatch(seed: number, maxPlayers = 25): MatchState {
  const rand = createRng(`setup:${seed}`);
  const total = 5 + Math.floor(rand() * (maxPlayers - 4));
  const werewolves = 1 + Math.floor(rand() * Math.min(Math.floor((total - 1) / 2), 4));
  const roleCounts: Partial<Record<RoleId, number>> = { werewolf: werewolves };
  let remaining = total - werewolves;

  const candidates = [...SINGLETON_ROLES, ...MULTIPLE_ROLES].sort(() => rand() - 0.5);
  for (const role of candidates) {
    if (remaining === 0 || rand() < 0.35) continue;
    const count = SINGLETON_ROLES.includes(role) ? 1 : Math.min(remaining, 1 + Math.floor(rand() * 2));
    roleCounts[role] = count;
    remaining -= count;
  }
  roleCounts.villager = remaining;

  const players = Array.from({ length: total }, (_, index) => ({ id: `p${index + 1}`, name: `Jogador ${index + 1}` }));
  const match = createMatch(
    {
      id: `fuzz-${seed}`,
      name: `Fuzz ${seed}`,
      players,
      roleCounts,
      dayDurationMinutes: 1 + Math.floor(rand() * 10),
    },
    createRng(`roles:${seed}`),
  );
  return match;
}
