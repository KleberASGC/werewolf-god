import type {
  DiscussionTimer,
  InvestigationResult,
  MatchPhase,
  MatchState,
  MentalistComparisonResult,
  NightAction,
  NightActionRecord,
  VoteChoice,
  VoteHistoryEntry,
  WinningTeam,
} from "../domain/match";
import type { RandomSource } from "../domain/match-setup";
import type { VoteTally } from "../domain/match-selectors";
import type { NightCallDraft } from "../domain/night-calls";
import type { NightRole, RoleId } from "../domain/ruleset-v1";

/** T0 leitura · T1 reconhecer · T2 decisão de jogo · T3 ação global/destrutiva. */
export type Tier = "info" | "ack" | "decision" | "irreversible";

export type SlideKind =
  | "narration"
  | "wake"
  | "choose"
  | "reveal"
  | "recap"
  | "gate"
  | "timer"
  | "vote"
  | "result"
  | "summary"
  | "recover";

export type SlidePhase = "setup" | "night" | "dawn" | "day" | "vote" | "end";

export type SlideStatus = "past" | "live" | "future";

export type SlideInteraction =
  | "none"
  | "choose-one"
  | "choose-two"
  | "optional"
  | "dual-power"
  | "timer"
  | "vote";

/** Posição do motor em que um commit ainda pode ser aplicado. */
export interface CommitExpectation {
  round: number;
  phase: MatchPhase;
  /** Próxima chamada da noite ou próximo votante, conforme a fase. */
  index?: number;
  awakening?: boolean;
  discussionStatuses?: DiscussionTimer["status"][];
}

/** Entrada do commit: a seleção da noite e/ou os dados de relógio, voto e sorteio do dia. */
export type SlidePayload = NightCallDraft & {
  nowMs?: number;
  choice?: VoteChoice;
  random?: RandomSource;
};

export interface SlideCommit {
  expected: CommitExpectation;
  confirm?: {
    summary: (match: MatchState, payload?: SlidePayload) => string;
    consequence?: string;
  };
  /** Lança se `expected` não corresponde ao estado; a transição em si é do motor. */
  run: (match: MatchState, payload?: SlidePayload) => MatchState;
}

export type SlideActionId = "end-discussion" | "skip-voting";

/** Ação secundária do slide, sempre irreversível e confirmada à parte. */
export interface SlideAction {
  id: SlideActionId;
  tier: Tier;
  commit: SlideCommit;
}

export type SlideNote =
  | { kind: "spellcaster-touch"; playerId: string }
  | { kind: "silenced"; playerId: string }
  | { kind: "pending-conversion"; playerId: string }
  | { kind: "blocked-attack"; playerId: string };

export interface SlideDawn {
  announcement: "deaths" | "no-deaths";
  eliminatedPlayerIds: string[];
}

export interface SlideVote {
  /** Total de votantes sorteados para a votação. */
  total: number;
  /** Slide por votante: posição, quem vota e em quem pode votar. */
  index?: number;
  voterId?: string;
  candidateIds?: string[];
  /** Contagem parcial; privada, a UI a mantém recolhida. */
  tally?: VoteTally;
  /** Voto já registrado (slides passados, somente leitura). */
  recordedChoice?: VoteChoice;
  /** Slide de votação decidida: votos que ainda faltavam (0 = todos votaram). */
  remaining?: number;
}

export interface SlideSummary {
  winner?: WinningTeam;
  round: number;
}

export type SlideReveal =
  | { kind: "seer"; result?: InvestigationResult }
  | { kind: "mentalist"; result?: MentalistComparisonResult }
  | { kind: "cursed"; playerIds: string[] };

export interface Slide {
  /** Estável entre chamadas: depende só de rodada, papel e etapa. */
  id: string;
  kind: SlideKind;
  phase: SlidePhase;
  role?: RoleId;
  status: SlideStatus;
  tier: Tier;
  title: string;
  script?: string[];
  interaction: SlideInteraction;
  privateNotes?: SlideNote[];
  /** Jogadores vivos do papel chamado na chamada ou escolha noturna. */
  members?: string[];
  /** Papel anterior da sequência, que "volta a dormir" antes desta chamada. */
  sleepingRole?: NightRole;
  /** Ação já registrada para o papel (slides "choose"). */
  recordedAction?: NightAction;
  reveal?: SlideReveal;
  recap?: NightActionRecord[];
  dawn?: SlideDawn;
  /** Relógio da discussão (slide "timer"). */
  timer?: DiscussionTimer;
  /** Jogador silenciado pelo Conjurador no dia em andamento. */
  silencedPlayerId?: string;
  vote?: SlideVote;
  /** Desfecho da votação (slide "result"). */
  voteResult?: VoteHistoryEntry;
  /** Time vencedor anunciado junto ao resultado da noite ou da votação. */
  winner?: WinningTeam;
  summary?: SlideSummary;
  actions?: SlideAction[];
  /** Presente somente no slide em que o avanço do jogo acontece agora. */
  commit?: SlideCommit;
}
