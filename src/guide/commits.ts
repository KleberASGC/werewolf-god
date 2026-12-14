import {
  awakenCursed,
  continueAfterMentalistResult,
  continueAfterSeerResult,
  endDiscussion,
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
} from "../domain/match-engine";
import type { MatchPhase, MatchState, NightAction } from "../domain/match";
import { describeNightCall, type NightCallDraft } from "../domain/night-calls";
import type { NightRole } from "../domain/ruleset-v1";
import type { CommitExpectation, SlideCommit, SlidePayload } from "./slide";

const NIGHT_PHASES: MatchPhase[] = ["night", "seer-result", "mentalist-result", "night-resolution"];

export function isCommitCurrent(match: MatchState, expected: CommitExpectation): boolean {
  const isNight = NIGHT_PHASES.includes(match.phase);
  const index = match.phase === "voting" ? match.voting?.nextVoterIndex : match.night?.nextCallIndex;
  return (
    match.round === expected.round &&
    match.phase === expected.phase &&
    (expected.index === undefined || index === expected.index) &&
    (!isNight || (expected.awakening ?? false) === (match.night?.awakeningRequired === true)) &&
    (expected.discussionStatuses === undefined ||
      (match.discussion !== undefined && expected.discussionStatuses.includes(match.discussion.status)))
  );
}

function createCommit(
  expected: CommitExpectation,
  transition: (match: MatchState, payload?: SlidePayload) => MatchState,
  confirm?: SlideCommit["confirm"],
): SlideCommit {
  return {
    expected,
    ...(confirm ? { confirm } : {}),
    run: (match, payload) => {
      if (!isCommitCurrent(match, expected)) {
        throw new Error("A partida mudou desde que este slide foi exibido.");
      }
      return transition(match, payload);
    },
  };
}

function requireSlot(draft: NightCallDraft, slot: keyof NightCallDraft): string {
  const value = draft[slot];
  if (value === undefined) {
    throw new Error("Selecione todos os jogadores antes de confirmar.");
  }
  return value;
}

/** Traduz a seleção da UI para a ação do motor; sem seleção, a chamada segue sem ação. */
function draftToAction(role: NightRole, draft: NightCallDraft = {}): NightAction | undefined {
  if (Object.values(draft).every((value) => value === undefined)) return undefined;

  switch (role) {
    case "werewolf":
      return { kind: "werewolf-attack", targetId: requireSlot(draft, "target") };
    case "bodyguard":
      return { kind: "bodyguard-protect", targetId: requireSlot(draft, "target") };
    case "priest":
      return { kind: "priest-protect", targetId: requireSlot(draft, "target") };
    case "seer":
      return { kind: "seer-investigate", targetId: requireSlot(draft, "target") };
    case "revealer":
      return { kind: "revealer-denounce", targetId: requireSlot(draft, "target") };
    case "spellcaster":
      return { kind: "spellcaster-silence", targetId: requireSlot(draft, "target") };
    case "hooker":
      return { kind: "hooker-sleep", targetId: requireSlot(draft, "target") };
    case "cupid":
      return {
        kind: "cupid-link",
        firstTargetId: requireSlot(draft, "first"),
        secondTargetId: requireSlot(draft, "second"),
      };
    case "mentalist":
      return {
        kind: "mentalist-compare",
        firstTargetId: requireSlot(draft, "first"),
        secondTargetId: requireSlot(draft, "second"),
      };
    case "witch":
      return {
        kind: "witch",
        ...(draft.protect !== undefined ? { protectTargetId: draft.protect } : {}),
        ...(draft.eliminate !== undefined ? { eliminateTargetId: draft.eliminate } : {}),
      };
  }
}

function summarizeDraft(match: MatchState, role: NightRole, draft: NightCallDraft = {}): string {
  const lines = describeNightCall(match, role, draft).slots.flatMap((slot) => {
    const playerId = draft[slot.id];
    const player = match.players.find((candidate) => candidate.id === playerId);
    return player ? [`${slot.label}: ${player.name}`] : [];
  });
  return lines.length ? lines.join(" · ") : "Nenhuma ação será registrada.";
}

export function createNightCallCommit(round: number, role: NightRole, index: number): SlideCommit {
  return createCommit(
    { round, phase: "night", index },
    (match, payload) => submitNightCall(match, role, draftToAction(role, payload)),
    {
      summary: (match, payload) => summarizeDraft(match, role, payload),
      consequence: "Não poderá ser alterado.",
    },
  );
}

/** Chamada de um papel sem vivos ou sem poder disponível: segue sem ação. */
export function createSilentCallCommit(round: number, role: NightRole, index: number): SlideCommit {
  return createCommit({ round, phase: "night", index }, (match) => submitNightCall(match, role));
}

export function createAwakenCursedCommit(round: number): SlideCommit {
  return createCommit({ round, phase: "night", index: 0, awakening: true }, (match) => awakenCursed(match));
}

export function createSeerResultCommit(round: number, index: number): SlideCommit {
  return createCommit({ round, phase: "seer-result", index }, (match) => continueAfterSeerResult(match));
}

export function createMentalistResultCommit(round: number, index: number): SlideCommit {
  return createCommit(
    { round, phase: "mentalist-result", index },
    (match) => continueAfterMentalistResult(match),
  );
}

export function createResolveNightCommit(round: number, index: number): SlideCommit {
  return createCommit(
    { round, phase: "night-resolution", index },
    (match) => resolveNight(match).match,
    {
      summary: () => "A noite será resolvida.",
      consequence: "As ações da noite não poderão ser alteradas.",
    },
  );
}

export function createStartMatchCommit(round: number): SlideCommit {
  return createCommit({ round, phase: "prepared" }, (match) => startMatch(match), {
    summary: () => "A primeira noite vai começar.",
    consequence: "Os papéis não poderão ser redistribuídos.",
  });
}

const nowOf = (payload?: SlidePayload) => payload?.nowMs ?? Date.now();

export function createStartDiscussionCommit(round: number): SlideCommit {
  return createCommit({ round, phase: "dawn" }, (match, payload) => startDiscussion(match, nowOf(payload)));
}

export function createPauseDiscussionCommit(round: number): SlideCommit {
  return createCommit(
    { round, phase: "discussion", discussionStatuses: ["running"] },
    (match, payload) => pauseDiscussion(match, nowOf(payload)),
  );
}

export function createResumeDiscussionCommit(round: number): SlideCommit {
  return createCommit(
    { round, phase: "discussion", discussionStatuses: ["paused"] },
    (match, payload) => resumeDiscussion(match, nowOf(payload)),
  );
}

export function createEndDiscussionCommit(round: number): SlideCommit {
  return createCommit(
    { round, phase: "discussion", discussionStatuses: ["running", "paused"] },
    (match, payload) => endDiscussion(match, nowOf(payload)),
    {
      summary: () => "A discussão será encerrada antes do tempo.",
      consequence: "O tempo restante será descartado.",
    },
  );
}

export function createStartVotingCommit(round: number): SlideCommit {
  return createCommit(
    { round, phase: "discussion", discussionStatuses: ["ended", "expired"] },
    (match, payload) => startVoting(match, payload?.random),
  );
}

export function createSkipVotingCommit(round: number): SlideCommit {
  return createCommit(
    { round, phase: "discussion", discussionStatuses: ["ended", "expired"] },
    (match) => skipVoting(match),
    {
      summary: () => "A votação será pulada e a próxima noite começa.",
      consequence: "Ninguém será exilado nesta rodada.",
    },
  );
}

function summarizeVote(match: MatchState, payload?: SlidePayload): string {
  const nameOf = (playerId: string | undefined) =>
    match.players.find((player) => player.id === playerId)?.name ?? "—";
  const voter = nameOf(match.voting?.order[match.voting.nextVoterIndex]);
  if (payload?.choice?.kind === "annul") return `${voter} anula o voto.`;
  if (payload?.choice?.kind === "player") return `${voter} vota em ${nameOf(payload.choice.playerId)}.`;
  return "Nenhum voto selecionado.";
}

export function createVoteCommit(round: number, index: number): SlideCommit {
  return createCommit(
    { round, phase: "voting", index },
    (match, payload) => {
      const voterId = match.voting?.order[index];
      if (voterId === undefined) throw new Error("Não há votante aguardando.");
      if (!payload?.choice) throw new Error("Escolha um voto antes de confirmar.");
      return recordVote(match, voterId, payload.choice);
    },
    { summary: summarizeVote, consequence: "Não poderá ser alterado." },
  );
}

export function createResolveVotingCommit(round: number, index: number): SlideCommit {
  return createCommit({ round, phase: "voting", index }, (match) => resolveVoting(match).match, {
    summary: () => "A votação será apurada.",
    consequence: "Os votos não poderão ser alterados.",
  });
}

export function createStartNextNightCommit(round: number): SlideCommit {
  return createCommit({ round, phase: "ready-for-night" }, (match) => startNextNight(match), {
    summary: () => `A noite ${round + 1} vai começar.`,
  });
}
