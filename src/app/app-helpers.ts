import type { MatchPlayer, MatchState } from "../domain/match";
import type { RoleId } from "../domain/ruleset-v1";

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Ocorreu um erro inesperado.";
}

export function getRoleCounts(players: MatchPlayer[]): Record<RoleId, number> {
  return players.reduce<Record<RoleId, number>>((counts, player) => {
    counts[player.convertedFromCursed ? "cursed" : player.role] += 1;
    return counts;
  }, {
    werewolf: 0,
    bodyguard: 0,
    witch: 0,
    seer: 0,
    revealer: 0,
    lycan: 0,
    cursed: 0,
    spellcaster: 0,
    cupid: 0,
    hooker: 0,
    mentalist: 0,
    priest: 0,
    villager: 0,
  });
}

export function playerName(match: MatchState, playerId: string): string {
  return match.players.find((player) => player.id === playerId)?.name ?? "Participante";
}
