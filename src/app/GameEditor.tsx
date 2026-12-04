import { useState, type FormEvent } from "react";
import { createGame, type Game } from "../domain/game";
import type { MatchState } from "../domain/match";
import { ROLE_IDS, type RoleId } from "../domain/ruleset-v1";
import { INITIAL_ROLE_COUNTS } from "../content/roles";
import { errorMessage, getRoleCounts } from "./app-helpers";
import { RoleCountGroups } from "./RoleCountGroups";

export function GameEditor({
  game,
  match,
  onSave,
  onCancel,
  restartOnSave = false,
  submitLabel = "Salvar alterações",
}: {
  game: Game;
  match?: MatchState;
  onSave: (
    updatedGame: Game,
    roleCounts?: Record<RoleId, number>,
    restart?: boolean,
  ) => Promise<void>;
  onCancel: () => void;
  restartOnSave?: boolean;
  submitLabel?: string;
}) {
  const [name, setName] = useState(game.name);
  const [players, setPlayers] = useState(game.players.map((player) => ({ ...player })));
  const [roleCounts, setRoleCounts] = useState(
    match ? getRoleCounts(match.players) : INITIAL_ROLE_COUNTS,
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function updatePlayerName(index: number, value: string) {
    setPlayers((current) =>
      current.map((player, currentIndex) =>
        currentIndex === index ? { ...player, name: value } : player,
      ),
    );
  }

  function removePlayer(id: string) {
    setPlayers((current) => current.filter((player) => player.id !== id));
    if (match) {
      setRoleCounts((current) => ({
        ...current,
        villager: Math.max(0, current.villager - 1),
      }));
    }
  }

  function addPlayer() {
    setPlayers((current) => [...current, { id: crypto.randomUUID(), name: "" }]);
    if (match) {
      setRoleCounts((current) => ({ ...current, villager: current.villager + 1 }));
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    try {
      const rosterChanged = players.length !== game.players.length ||
        players.some((player) => !game.players.some((savedPlayer) => savedPlayer.id === player.id));
      const currentRoleCounts = match ? getRoleCounts(match.players) : null;
      const roleCountsChanged = !!currentRoleCounts && ROLE_IDS.some(
        (role) => roleCounts[role] !== currentRoleCounts[role],
      );
      const restart = !!match && (restartOnSave || rosterChanged || roleCountsChanged);
      if (restart && !window.confirm(
        "Esta ação iniciará uma nova partida com novo sorteio. O progresso atual será substituído. Continuar?",
      )) return;

      const updatedGame = createGame({
        id: game.id,
        name,
        players,
        createdAt: game.createdAt,
      });

      setSaving(true);
      await onSave(
        { ...updatedGame, updatedAt: new Date().toISOString() },
        match ? roleCounts : undefined,
        restart,
      );
    } catch (saveError: unknown) {
      setError(errorMessage(saveError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="game-editor" onSubmit={handleSubmit}>
      <label className="field-label" htmlFor="edit-game-name">Nome da partida</label>
      <input
        id="edit-game-name"
        maxLength={60}
        onChange={(event) => setName(event.target.value)}
        required
        value={name}
      />
      <div className="players-heading">
        <span className="field-label">Participantes</span>
        <span className="field-hint">{players.length} de 75</span>
      </div>
      <div className="player-fields">
        {players.map((player, index) => (
          <div className="player-field" key={player.id}>
            <span className="player-index" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
            <input
              aria-label={`Nome do participante editado ${index + 1}`}
              maxLength={40}
              onChange={(event) => updatePlayerName(index, event.target.value)}
              required
              value={player.name}
            />
            {players.length > 1 && (
              <button
                aria-label={`Remover participante editado ${index + 1}`}
                className="remove-player"
                onClick={() => removePlayer(player.id)}
                type="button"
              >
                ×
              </button>
            )}
          </div>
        ))}
      </div>
      <button
        className="add-player"
        disabled={players.length >= 75}
        onClick={addPlayer}
        type="button"
      >
        <span aria-hidden="true">+</span> Adicionar participante
      </button>
      {match && (
        <div className="setup-options">
          <p className="detail-label">CARTAS POR FUNÇÃO</p>
          <p className="field-hint">
            Ajuste as quantidades para corresponder aos {players.length} participantes.
          </p>
          <RoleCountGroups
            onChange={(role, value) => setRoleCounts((counts) => ({ ...counts, [role]: value }))}
            roleCounts={roleCounts}
          />
          <p className="field-hint">
            Total: {Object.values(roleCounts).reduce((total, count) => total + count, 0)} cartas.
          </p>
        </div>
      )}
      {error && <p className="message error-message" role="alert">{error}</p>}
      <div className="button-row">
        <button className="primary-button" disabled={saving} type="submit">
          {saving ? "Salvando..." : submitLabel}
        </button>
        <button className="secondary-button" disabled={saving} onClick={onCancel} type="button">
          Cancelar
        </button>
      </div>
    </form>
  );
}
