import type { MatchState } from "../domain/match";
import { buildDayDeck } from "./day-deck";
import { buildNightDeck } from "./night-deck";
import type { Slide } from "./slide";

/** Deck da partida derivado do estado; cada fase tem seu construtor e as demais devolvem `[]`. */
export function buildDeck(match: MatchState): Slide[] {
  return [...buildNightDeck(match), ...buildDayDeck(match)];
}

/**
 * Slide exibido agora. `cursor` é o deslocamento local entre os slides vivos
 * (navegação sem efeito no jogo); fora do intervalo, é limitado às pontas.
 */
export function getLiveSlide(match: MatchState, cursor = 0): Slide | undefined {
  const live = buildDeck(match).filter((slide) => slide.status === "live");
  if (live.length === 0) return undefined;
  return live[Math.min(Math.max(Math.trunc(cursor), 0), live.length - 1)];
}
