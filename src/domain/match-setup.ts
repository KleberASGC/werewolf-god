import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  ROLE_IDS,
  RULESET_V1_ID,
  type RoleId,
} from "./ruleset-v1";
import type { MatchPlayer, MatchState } from "./match";

export type RandomSource = () => number;

export interface PlayerInput {
  id: string;
  name: string;
}

export interface CreateMatchInput {
  id: string;
  name: string;
  players: PlayerInput[];
  roleCounts: Partial<Record<RoleId, number>>;
  dayDurationMinutes: number;
}

export interface Issue {
  message: string;
}

const defaultRandom: RandomSource = Math.random;

function getRoleCounts(roleCounts: Partial<Record<RoleId, number>>): Record<RoleId, number> {
  return {
    werewolf: roleCounts.werewolf ?? 0,
    bodyguard: roleCounts.bodyguard ?? 0,
    witch: roleCounts.witch ?? 0,
    seer: roleCounts.seer ?? 0,
    revealer: roleCounts.revealer ?? 0,
    lycan: roleCounts.lycan ?? 0,
    cursed: roleCounts.cursed ?? 0,
    spellcaster: roleCounts.spellcaster ?? 0,
    cupid: roleCounts.cupid ?? 0,
    hooker: roleCounts.hooker ?? 0,
    mentalist: roleCounts.mentalist ?? 0,
    priest: roleCounts.priest ?? 0,
    villager: roleCounts.villager ?? 0,
  };
}

export function validateMatchSetup(input: CreateMatchInput): Issue[] {
  const issues: Issue[] = [];
  const name = input.name.trim();
  const players = input.players.map((player) => ({
    id: player.id.trim(),
    name: player.name.trim(),
  }));

  if (!input.id.trim()) {
    issues.push({ message: "A partida precisa de um identificador." });
  }
  if (!name) {
    issues.push({ message: "Dê um nome para a partida." });
  }
  if (players.length < MIN_PLAYERS || players.length > MAX_PLAYERS) {
    issues.push({
      message: `A partida deve ter entre ${MIN_PLAYERS} e ${MAX_PLAYERS} jogadores.`,
    });
  }
  if (players.some((player) => !player.id || !player.name)) {
    issues.push({ message: "Informe um identificador e um nome para cada jogador." });
  }
  if (new Set(players.map((player) => player.id)).size !== players.length) {
    issues.push({ message: "Cada jogador precisa ter um identificador único." });
  }

  const knownRoles = new Set<string>(ROLE_IDS);
  const unknownRoles = Object.keys(input.roleCounts).filter((role) => !knownRoles.has(role));
  if (unknownRoles.length > 0) {
    issues.push({ message: "A composição contém uma função desconhecida." });
  }

  const counts = getRoleCounts(input.roleCounts);
  if (Object.values(counts).some((count) => !Number.isInteger(count) || count < 0)) {
    issues.push({
      message: "A quantidade de cartas de cada função deve ser um inteiro não negativo.",
    });
  }

  const totalCards = Object.values(counts).reduce((total, count) => total + count, 0);
  if (totalCards !== players.length) {
    issues.push({
      message: "A quantidade total de cartas deve ser igual à quantidade de jogadores.",
    });
  }
  if (counts.werewolf < 1) {
    issues.push({ message: "A partida precisa ter ao menos um Lobisomem." });
  }
  if (counts.werewolf >= players.length - counts.werewolf) {
    issues.push({ message: "Deve haver mais jogadores não Lobisomens do que Lobisomens." });
  }
  if (counts.cursed > 1) {
    issues.push({ message: "A partida pode ter no máximo um Amaldiçoado." });
  }
  if (counts.revealer > 1) {
    issues.push({ message: "A partida pode ter no máximo um Denunciador." });
  }
  if (counts.cupid > 1) {
    issues.push({ message: "A partida pode ter no máximo um Cupido." });
  }
  if (counts.hooker > 1) {
    issues.push({ message: "A partida pode ter no máximo uma Quenga." });
  }
  if (counts.mentalist > 1) {
    issues.push({ message: "A partida pode ter no máximo um Mentalista." });
  }
  if (counts.priest > 1) {
    issues.push({ message: "A partida pode ter no máximo um Padre." });
  }

  if (
    !Number.isInteger(input.dayDurationMinutes) ||
    input.dayDurationMinutes < 1 ||
    input.dayDurationMinutes > 10
  ) {
    issues.push({
      message: "A duração do dia deve ser um número inteiro entre 1 e 10 minutos.",
    });
  }

  return issues;
}

function shuffle<T>(values: T[], random: RandomSource): T[] {
  const shuffled = [...values];

  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const sample = random();
    if (!Number.isFinite(sample) || sample < 0 || sample >= 1) {
      throw new Error("A fonte aleatória deve retornar um valor entre 0 e 1.");
    }

    const swapIndex = Math.floor(sample * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }

  return shuffled;
}

export function createMatch(
  input: CreateMatchInput,
  random: RandomSource = defaultRandom,
): MatchState {
  const issues = validateMatchSetup(input);
  if (issues.length > 0) {
    throw new Error(issues[0].message);
  }

  const name = input.name.trim();
  const players = input.players.map((player) => ({
    id: player.id.trim(),
    name: player.name.trim(),
  }));
  const counts = getRoleCounts(input.roleCounts);

  const roles = ROLE_IDS.flatMap((role) => Array<RoleId>(counts[role]).fill(role));
  const shuffledRoles = shuffle(roles, random);
  const assignedPlayers: MatchPlayer[] = players.map((player, index) => ({
    ...player,
    role: shuffledRoles[index],
    status: "alive",
  }));

  return {
    id: input.id.trim(),
    name,
    rulesetId: RULESET_V1_ID,
    players: assignedPlayers,
    dayDurationMinutes: input.dayDurationMinutes,
    phase: "prepared",
    round: 0,
    witchResources: {
      protectionUsed: false,
      eliminationUsed: false,
    },
    priestProtectionUsed: false,
    history: [],
  };
}

export function shuffleOrder<T>(values: T[], random: RandomSource = defaultRandom): T[] {
  return shuffle(values, random);
}
