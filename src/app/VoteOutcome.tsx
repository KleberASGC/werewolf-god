import type { MatchState } from "../domain/match";
import { playerName } from "./app-helpers";

export function VoteOutcome({ match }: { match: MatchState }) {
  const entry = [...match.history].reverse().find((item) => item.type === "vote-resolved");
  if (!entry || entry.type !== "vote-resolved") return null;

  const labels: Record<typeof entry.outcome, string> = {
    "annulled-majority": "Anulada por maioria de votos para anular",
    "annulled-tie": "Anulada por empate no maior número de votos",
    "annulled-plurality": "Anulada: “anular” recebeu mais votos, sem maioria",
    exiled: `Exílio de ${playerName(match, entry.exiledPlayerId!)}`,
  };
  return (
    <div>
      <p><strong>{labels[entry.outcome]}</strong></p>
      <p>Votos para anular: {entry.annulVotes}.</p>
      <ul className="private-list">
        {Object.entries(entry.counts).map(([id, count]) => (
          <li key={id}><span>{playerName(match, id)}</span><strong>{count}</strong></li>
        ))}
      </ul>
    </div>
  );
}
