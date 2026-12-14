import type { MatchSummary } from "../infrastructure/game-repository";

export function formatMatchPhase(
  phase: MatchSummary["phase"],
  round: number,
  withoutProgress = false,
): string {
  if (withoutProgress) return "Sem progresso · preparar";
  switch (phase) {
    case "prepared":
      return "Preparação";
    case "night":
      return `Noite ${round}`;
    case "seer-result":
      return `Noite ${round} · resultado da Vidente`;
    case "mentalist-result":
      return `Noite ${round} · resultado do Mentalista`;
    case "night-resolution":
      return `Noite ${round} · resolução`;
    case "dawn":
      return `Amanhecer · Noite ${round}`;
    case "discussion":
      return `Discussão · Dia ${round}`;
    case "voting":
      return `Votação · Dia ${round}`;
    case "ready-for-night":
      return "Pronta para a próxima noite";
    case "finished":
      return "Concluída";
    case "incompatible":
      return "Progresso incompatível";
  }
}

export function formatUpdatedAt(value?: string): string {
  if (!value) return "data indisponível";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "data indisponível";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}
