import type { MatchState } from "../domain/match";
import { buildDayDeck } from "./day-deck";
import { buildNightDeck } from "./night-deck";
import type { Slide } from "./slide";

/** Deck da partida derivado do estado; cada fase tem seu construtor e as demais devolvem `[]`. */
export function buildDeck(match: MatchState): Slide[] {
  return [...buildNightDeck(match), ...buildDayDeck(match)];
}

/** Estado que não corresponde a nenhuma etapa do guia: explica e leva a backup ou biblioteca. */
export function buildRecoverSlide(match: MatchState): Slide {
  return {
    id: `recover:${match.phase}`,
    kind: "recover",
    phase: "setup",
    status: "live",
    tier: "info",
    title: "Não foi possível continuar esta partida",
    script: [
      "O progresso salvo não corresponde a nenhuma etapa do guia.",
      "Nada foi alterado. Exporte um backup para guardar os dados e volte à biblioteca.",
    ],
    interaction: "none",
  };
}

/**
 * Deck exibido pelo guia: igual ao de `buildDeck`, mas um estado que não
 * produz slide vivo (ou que quebra o construtor) vira o slide `recover`
 * em vez de derrubar a tela.
 */
export function buildGuideDeck(match: MatchState): Slide[] {
  try {
    const deck = buildDeck(match);
    if (deck.some((slide) => slide.status === "live")) return deck;
  } catch {
    // Cai no slide de recuperação abaixo.
  }
  return [buildRecoverSlide(match)];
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
