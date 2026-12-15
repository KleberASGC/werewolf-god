import type { MatchState } from "../domain/match";
import { isVotingDecided } from "../domain/match-engine";
import {
  getDawnReport,
  getLatestVote,
  getSilencedPlayerId,
  getVoteCandidateIds,
  getVoteTally,
} from "../domain/match-selectors";
import {
  createEndDiscussionCommit,
  createPauseDiscussionCommit,
  createResolveVotingCommit,
  createResumeDiscussionCommit,
  createSkipVotingCommit,
  createStartDiscussionCommit,
  createStartMatchCommit,
  createStartNextNightCommit,
  createStartVotingCommit,
  createVoteCommit,
} from "./commits";
import { assignStatuses, type DeckEntry } from "./deck-entries";
import { GUIDE_SCRIPTS } from "./scripts";
import type { Slide, SlideNote } from "./slide";

function buildPreparedEntries(match: MatchState): DeckEntry[] {
  return [
    {
      slide: {
        id: "setup:start",
        kind: "gate",
        phase: "setup",
        tier: "irreversible",
        title: "Começar a primeira noite",
        script: [...GUIDE_SCRIPTS.setup.start],
        interaction: "none",
      },
      commit: createStartMatchCommit(match.round),
    },
  ];
}

function getDawnNotes(match: MatchState): SlideNote[] {
  const report = getDawnReport(match);
  if (!report) return [];
  return [
    ...report.privateNotes.pendingCursedConversionPlayerIds.map(
      (playerId): SlideNote => ({ kind: "pending-conversion", playerId }),
    ),
    ...report.blockedAttackTargetIds.map((playerId): SlideNote => ({ kind: "blocked-attack", playerId })),
    ...(report.privateNotes.silencedPlayerId
      ? [{ kind: "silenced", playerId: report.privateNotes.silencedPlayerId } satisfies SlideNote]
      : []),
  ];
}

function dawnAnnouncement(match: MatchState): DeckEntry["slide"] {
  const report = getDawnReport(match);
  return {
    id: `n${match.round}:dawn:announce`,
    kind: "narration",
    phase: "dawn",
    tier: "info",
    title: "Amanhecer",
    script: [...GUIDE_SCRIPTS.dawn.announce],
    interaction: "none",
    ...(report ? { dawn: report.public } : {}),
    ...(match.phase === "finished" && match.winner ? { winner: match.winner } : {}),
  };
}

function buildDawnEntries(match: MatchState): DeckEntry[] {
  const notes = getDawnNotes(match);
  const commit = createStartDiscussionCommit(match.round);
  const announce = dawnAnnouncement(match);

  if (notes.length === 0) {
    return [{ slide: { ...announce, tier: "ack" }, commit }];
  }
  return [
    { slide: announce },
    {
      slide: {
        id: `n${match.round}:dawn:private`,
        kind: "narration",
        phase: "dawn",
        tier: "ack",
        title: "Só para você",
        script: [...GUIDE_SCRIPTS.dawn.private],
        interaction: "none",
        privateNotes: notes,
      },
      commit,
    },
  ];
}

function buildDiscussionEntries(match: MatchState): DeckEntry[] {
  const { round, discussion } = match;
  const silencedPlayerId = getSilencedPlayerId(match);
  const slide: DeckEntry["slide"] = {
    id: `n${round}:discussion:timer`,
    kind: "timer",
    phase: "day",
    tier: "ack",
    title: "Discussão",
    script: [...GUIDE_SCRIPTS.discussion.open],
    interaction: "timer",
    ...(discussion ? { timer: discussion } : {}),
    ...(silencedPlayerId ? { silencedPlayerId } : {}),
  };
  if (!discussion) return [{ slide }];

  const over = discussion.status === "ended" || discussion.status === "expired";
  const commit = over
    ? createStartVotingCommit(round)
    : discussion.status === "paused"
      ? createResumeDiscussionCommit(round)
      : createPauseDiscussionCommit(round);
  const actions: DeckEntry["actions"] = over
    ? [{ id: "skip-voting", tier: "irreversible", commit: createSkipVotingCommit(round) }]
    : [{ id: "end-discussion", tier: "irreversible", commit: createEndDiscussionCommit(round) }];

  return [{ slide, commit, actions }];
}

function buildVotingEntries(match: MatchState): DeckEntry[] {
  const voting = match.voting;
  if (!voting) return [];

  const { round } = match;
  const prefix = `n${round}:vote`;
  const total = voting.order.length;
  const silencedPlayerId = getSilencedPlayerId(match);
  const silenced = silencedPlayerId ? { silencedPlayerId } : {};
  const decided = isVotingDecided(match);
  const lastVoter = decided ? voting.nextVoterIndex : total;
  const nameOf = (playerId: string) => match.players.find((player) => player.id === playerId)?.name ?? playerId;

  const entries: DeckEntry[] = [
    {
      slide: {
        id: `${prefix}:intro`,
        kind: "narration",
        phase: "vote",
        tier: "info",
        title: "Votação",
        script: [...GUIDE_SCRIPTS.voting.intro],
        interaction: "none",
        members: voting.order,
        vote: { total },
        ...silenced,
      },
    },
  ];

  for (let index = 0; index < lastVoter; index += 1) {
    const voterId = voting.order[index];
    const recorded = voting.votes[index];
    const isCurrent = index === voting.nextVoterIndex;
    entries.push({
      slide: {
        id: `${prefix}:${index}`,
        kind: "vote",
        phase: "vote",
        tier: "decision",
        title: `Vez de ${nameOf(voterId)}`,
        script: [...GUIDE_SCRIPTS.voting.vote],
        interaction: "vote",
        vote: {
          total,
          index,
          voterId,
          candidateIds: getVoteCandidateIds(match, voterId),
          ...(recorded ? { recordedChoice: recorded.choice } : {}),
          ...(isCurrent ? { tally: getVoteTally(voting.votes) } : {}),
        },
        ...silenced,
      },
      commit: createVoteCommit(round, index),
    });
  }

  entries.push({
    slide: {
      id: `${prefix}:decided`,
      kind: "gate",
      phase: "vote",
      tier: "ack",
      title: "Votação decidida",
      script: [...GUIDE_SCRIPTS.voting.decided],
      interaction: "none",
      vote: { total, remaining: total - voting.votes.length, tally: getVoteTally(voting.votes) },
    },
    commit: createResolveVotingCommit(round, decided ? voting.nextVoterIndex : total),
  });
  return entries;
}

function buildResultSlide(match: MatchState): DeckEntry["slide"] {
  const voteResult = getLatestVote(match);
  return {
    id: `n${match.round}:result`,
    kind: "result",
    phase: "vote",
    tier: "decision",
    title: "Resultado da votação",
    script: [...GUIDE_SCRIPTS.voting.result],
    interaction: "none",
    ...(voteResult?.round === match.round ? { voteResult } : {}),
    ...(match.phase === "finished" && match.winner ? { winner: match.winner } : {}),
  };
}

function buildReadyEntries(match: MatchState): DeckEntry[] {
  return [{ slide: buildResultSlide(match), commit: createStartNextNightCommit(match.round) }];
}

/** Fim de jogo: o último acontecimento (noite ou votação) e o resumo; sem commits, tudo é vivo. */
function buildFinishedDeck(match: MatchState): Slide[] {
  const last = match.history.at(-1);
  const slides: DeckEntry["slide"][] = [];
  if (last?.type === "night-resolved") slides.push({ ...dawnAnnouncement(match), id: `n${last.round}:dawn:announce` });
  if (last?.type === "vote-resolved") slides.push({ ...buildResultSlide(match), tier: "info" });
  slides.push({
    id: "end:summary",
    kind: "summary",
    phase: "end",
    tier: "info",
    title: "Fim de jogo",
    script: [...GUIDE_SCRIPTS.end.summary],
    interaction: "none",
    summary: { round: match.round, ...(match.winner ? { winner: match.winner } : {}) },
  });
  return slides.map((slide) => ({ ...slide, status: "live" }));
}

/** Deck das fases fora da noite: preparação, dia, votação e fim. */
export function buildDayDeck(match: MatchState): Slide[] {
  switch (match.phase) {
    case "prepared":
      return assignStatuses(match, buildPreparedEntries(match));
    case "dawn":
      return assignStatuses(match, buildDawnEntries(match));
    case "discussion":
      return assignStatuses(match, buildDiscussionEntries(match));
    case "voting":
      return assignStatuses(match, buildVotingEntries(match));
    case "ready-for-night":
      return assignStatuses(match, buildReadyEntries(match));
    case "finished":
      return buildFinishedDeck(match);
    default:
      return [];
  }
}
