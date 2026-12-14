import { appearsAsWerewolfToSeer } from "./ruleset-v1";
import type {
  InvestigationResult,
  MatchState,
  MentalistComparisonResult,
  NightActionRecord,
  NightHistoryEntry,
  VoteHistoryEntry,
  VoteRecord,
} from "./match";

export interface VoteTally {
  counts: Record<string, number>;
  annulVotes: number;
}

export interface DawnReport {
  round: number;
  public: {
    eliminatedPlayerIds: string[];
    announcement: "deaths" | "no-deaths";
  };
  privateNotes: {
    investigations: InvestigationResult[];
    mentalistComparisons: MentalistComparisonResult[];
    protectedPlayerIds: string[];
    convertedPlayerIds: string[];
    pendingCursedConversionPlayerIds: string[];
    silencedPlayerId?: string;
  };
  blockedAttackTargetIds: string[];
}

function currentNightActions(match: MatchState): NightActionRecord[] {
  return match.night?.actions ?? [];
}

/** Resultado da investigação da Vidente registrada na noite em andamento. */
export function getSeerResult(
  match: MatchState,
  actions: NightActionRecord[] = currentNightActions(match),
): InvestigationResult | undefined {
  for (const { action } of actions) {
    if (action.kind !== "seer-investigate") continue;
    const target = match.players.find((player) => player.id === action.targetId);
    if (!target) return undefined;
    return { targetId: target.id, isWerewolf: appearsAsWerewolfToSeer(target.role) };
  }
  return undefined;
}

/** Comparação do Mentalista; apenas o papel de Lobisomem conta como o time dos Lobisomens. */
export function getMentalistResult(
  match: MatchState,
  actions: NightActionRecord[] = currentNightActions(match),
): MentalistComparisonResult | undefined {
  for (const { action } of actions) {
    if (action.kind !== "mentalist-compare") continue;
    const first = match.players.find((player) => player.id === action.firstTargetId);
    const second = match.players.find((player) => player.id === action.secondTargetId);
    if (!first || !second) return undefined;
    return {
      firstTargetId: first.id,
      secondTargetId: second.id,
      sameTeam: (first.role === "werewolf") === (second.role === "werewolf"),
    };
  }
  return undefined;
}

export function getLatestNight(match: MatchState): NightHistoryEntry | undefined {
  for (let index = match.history.length - 1; index >= 0; index -= 1) {
    const entry = match.history[index];
    if (entry.type === "night-resolved") return entry;
  }
  return undefined;
}

export function getLatestVote(match: MatchState): VoteHistoryEntry | undefined {
  for (let index = match.history.length - 1; index >= 0; index -= 1) {
    const entry = match.history[index];
    if (entry.type === "vote-resolved") return entry;
  }
  return undefined;
}

/** Jogadores em quem `voterId` pode votar (vivos, exceto ele mesmo); anular é sempre permitido. */
export function getVoteCandidateIds(match: MatchState, voterId: string): string[] {
  return match.players
    .filter((player) => player.status === "alive" && player.id !== voterId)
    .map((player) => player.id);
}

export function getSilencedPlayerId(match: MatchState): string | undefined {
  const record = getLatestNight(match)?.actions.find(
    (candidate) => candidate.action.kind === "spellcaster-silence",
  );
  return record?.action.kind === "spellcaster-silence" ? record.action.targetId : undefined;
}

export function getVoteTally(votes: readonly VoteRecord[]): VoteTally {
  const counts: Record<string, number> = {};
  let annulVotes = 0;
  for (const { choice } of votes) {
    if (choice.kind === "annul") {
      annulVotes += 1;
    } else {
      counts[choice.playerId] = (counts[choice.playerId] ?? 0) + 1;
    }
  }
  return { counts, annulVotes };
}

export function getDawnReport(match: MatchState): DawnReport | undefined {
  const night = getLatestNight(match);
  if (!night) return undefined;

  const silencedPlayerId = getSilencedPlayerId(match);
  return {
    round: night.round,
    public: {
      eliminatedPlayerIds: night.eliminatedPlayerIds,
      announcement: night.eliminatedPlayerIds.length ? "deaths" : "no-deaths",
    },
    privateNotes: {
      investigations: night.investigations,
      mentalistComparisons: night.mentalistComparisons ?? [],
      protectedPlayerIds: night.protectedPlayerIds,
      convertedPlayerIds: night.convertedPlayerIds ?? [],
      pendingCursedConversionPlayerIds: night.pendingCursedConversionPlayerIds ?? [],
      ...(silencedPlayerId ? { silencedPlayerId } : {}),
    },
    blockedAttackTargetIds: night.blockedAttackTargetIds,
  };
}
