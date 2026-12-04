import type { MatchState } from "../domain/match";
import { ROLE_LABELS } from "../domain/ruleset-v1";

export function PlayerRoster({ match }: { match: MatchState }) {
  return (
    <div className="roster-section">
      <p className="detail-label">PARTICIPANTES E PAPÉIS · PRIVADO DO MESTRE</p>
      <ul className="roster-list">
        {match.players.map((player) => (
          <li key={player.id}>
            <span>{player.name}</span>
            <strong>{ROLE_LABELS[player.role]}</strong>
            <span className={`player-status ${player.status}`}>
              {player.status === "alive" ? "Vivo" : player.status === "dead" ? "Morto" : "Exilado"}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
