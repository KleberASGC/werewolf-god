import { useEffect, useState, type ReactNode } from "react";
import type { Game } from "../domain/game";
import { startMatch } from "../domain/match-engine";
import type { MatchState } from "../domain/match";
import { createMatch } from "../domain/match-setup";
import { ROLE_LABELS, type RoleId } from "../domain/ruleset-v1";
import { INITIAL_ROLE_COUNTS } from "../content/roles";
import { GameEditor } from "../app/GameEditor";
import { errorMessage, getRoleCounts } from "../app/app-helpers";
import {
  listGames,
  saveGameAndMatch,
  saveGame,
  saveMatch,
  getMatch,
} from "../infrastructure/game-repository";
import { ConfirmSheet } from "../ui/feedback-components";
import { Button, Card } from "../ui/primitives";
import type { ThemeName } from "../ui/theme-color";

type DistributionMode = "guided" | "overview";

export function SecretDistributionScreen({
  gameId,
  theme = "dusk",
}: {
  gameId: string;
  theme?: ThemeName;
}) {
  const [game, setGame] = useState<Game>();
  const [match, setMatch] = useState<MatchState>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [mode, setMode] = useState<DistributionMode>("guided");
  const [playerIndex, setPlayerIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void Promise.all([listGames(), getMatch(gameId)])
      .then(([games, savedMatch]) => {
        if (!active) return;
        const savedGame = games.find((item) => item.id === gameId);
        if (!savedGame) {
          setError("A partida não foi encontrada neste dispositivo.");
        } else if (savedMatch && savedMatch.phase !== "prepared" && savedMatch.phase !== "finished") {
          setError("Esta distribuição já foi concluída e a partida já começou.");
        } else {
          setGame(savedGame);
          setMatch(savedMatch);
          setEditing(savedMatch?.phase === "finished");
        }
      })
      .catch((loadError: unknown) => {
        if (active) setError(errorMessage(loadError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [gameId]);

  async function redrawMatch() {
    if (!game || !match || saving) return;
    setSaving(true);
    setError("");
    try {
      const redrawn = createMatch({
        id: match.id,
        name: match.name,
        players: game.players,
        roleCounts: getRoleCounts(match.players),
        dayDurationMinutes: match.dayDurationMinutes,
      });
      await saveGameAndMatch(game, redrawn);
      setMatch(redrawn);
      setPlayerIndex(0);
      setRevealed(false);
    } catch (saveError: unknown) {
      setError(errorMessage(saveError));
    } finally {
      setSaving(false);
    }
  }

  async function saveEdit(
    updatedGame: Game,
    roleCounts?: Record<RoleId, number>,
    restart = false,
  ) {
    if (saving) return;
    setError("");
    setSaving(true);
    try {
      if (!match) {
        await saveGame(updatedGame);
        setGame(updatedGame);
        setEditing(false);
        return;
      }

      let updatedMatch = match;
      if (restart) {
        updatedMatch = createMatch({
          id: match.id,
          name: updatedGame.name,
          players: updatedGame.players,
          roleCounts: roleCounts ?? getRoleCounts(match.players),
          dayDurationMinutes: match.dayDurationMinutes,
        });
      } else {
        const namesById = new Map(updatedGame.players.map((player) => [player.id, player.name]));
        updatedMatch = {
          ...match,
          name: updatedGame.name,
          players: match.players.map((player) => ({
            ...player,
            name: namesById.get(player.id) ?? player.name,
          })),
        };
      }
      await saveGameAndMatch(updatedGame, updatedMatch);
      setGame(updatedGame);
      setMatch(updatedMatch);
      setPlayerIndex(0);
      setRevealed(false);
      setEditing(false);
    } catch (saveError: unknown) {
      setError(errorMessage(saveError));
    } finally {
      setSaving(false);
    }
  }

  async function startNight() {
    if (!match || saving) return;
    setSaving(true);
    setError("");
    try {
      const started = startMatch(match);
      await saveMatch(started);
      window.location.hash = `#/guia/${encodeURIComponent(gameId)}`;
    } catch (saveError: unknown) {
      setError(errorMessage(saveError));
    } finally {
      setSaving(false);
    }
  }

  async function prepareMatch() {
    if (!game || saving) return;
    setSaving(true);
    setError("");
    try {
      const roleCounts = { ...INITIAL_ROLE_COUNTS };
      roleCounts.werewolf = 1;
      roleCounts.villager = Math.max(0, game.players.length - 1);
      const prepared = createMatch({
        id: game.id,
        name: game.name,
        players: game.players,
        roleCounts,
        dayDurationMinutes: 5,
      });
      await saveGameAndMatch(game, prepared);
      setMatch(prepared);
    } catch (saveError: unknown) {
      setError(errorMessage(saveError));
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <main className="outside-screen route-state">
        <Card><p role="status">Carregando distribuição secreta…</p></Card>
      </main>
    );
  }

  if (!game) {
    return (
      <main className="outside-screen route-state">
        <Card className="outside-screen__error">
          <h1>Distribuição indisponível</h1>
          <p role="alert">{error}</p>
          <a className="outside-screen__link-button" href="#/biblioteca">Voltar à Biblioteca</a>
        </Card>
      </main>
    );
  }

  if (!match) {
    return (
      <main className="outside-screen secret-distribution">
        <header className="outside-screen__heading">
          <div>
            <p className="outside-screen__eyebrow">PREPARAÇÃO DA MESA</p>
            <h1>{editing ? "Editar cadastro" : game.name}</h1>
            <p>{game.players.length} participantes cadastrados.</p>
          </div>
          <a className="outside-screen__text-link" href="#/biblioteca">Voltar à lista</a>
        </header>
        {error && <p className="outside-screen__error-message" role="alert">{error}</p>}
        {editing ? (
          <section className="secret-distribution__edit">
            <GameEditor
              game={game}
              onCancel={() => setEditing(false)}
              onSave={saveEdit}
            />
          </section>
        ) : (
          <Card className="outside-screen__empty">
            <p>Sorteie os papéis para começar a distribuição secreta.</p>
            <div className="secret-distribution__secondary-actions">
              <Button onClick={() => setEditing(true)} variant="secondary">Editar cadastro</Button>
              <Button disabled={saving} onClick={() => void prepareMatch()}>
                {saving ? "Preparando..." : "Sortear papéis e preparar esta partida"}
              </Button>
            </div>
          </Card>
        )}
      </main>
    );
  }

  const currentPlayer = match.players[playerIndex];
  const guidedComplete = playerIndex >= match.players.length;

  function advanceGuided() {
    setRevealed(false);
    setPlayerIndex((index) => Math.min(index + 1, match!.players.length));
  }

  let guidedContent: ReactNode;
  if (guidedComplete) {
    guidedContent = (
      <Card className="secret-distribution__guided secret-distribution__guided--complete">
        <p className="outside-screen__eyebrow">DISTRIBUIÇÃO CONCLUÍDA</p>
        <h2>Todos receberam suas cartas.</h2>
        <p>Guarde os papéis em segredo e comece quando todos estiverem prontos.</p>
      </Card>
    );
  } else {
    guidedContent = (
      <Card className="secret-distribution__guided">
        <p className="outside-screen__eyebrow">
          {String(playerIndex + 1).padStart(2, "0")} / {match.players.length}
        </p>
        <h2>Entregue a carta a <strong>{currentPlayer.name}</strong></h2>
        {!revealed ? (
          <>
            <p>Toque para revelar o papel. Os demais participantes não devem ver.</p>
            <Button onClick={() => setRevealed(true)}>Ver meu papel</Button>
          </>
        ) : (
          <>
            <div className="secret-distribution__role" role="status">
              <span>Papel secreto</span>
              <strong>{ROLE_LABELS[currentPlayer.role]}</strong>
            </div>
            <Button onClick={advanceGuided} variant="secondary">
              Ocultar e entregar ao próximo
            </Button>
          </>
        )}
      </Card>
    );
  }

  return (
    <main className="outside-screen secret-distribution">
      <header className="outside-screen__heading">
        <div>
          <p className="outside-screen__eyebrow">PREPARAÇÃO DA MESA</p>
          <h1>{editing ? "Editar cadastro" : "Distribuição secreta"}</h1>
          <p>{match.name} · {match.players.length} participantes</p>
        </div>
        <a className="outside-screen__text-link" href="#/biblioteca">Voltar à lista</a>
      </header>

      {error && <p className="outside-screen__error-message" role="alert">{error}</p>}

      {editing ? (
        <section className="secret-distribution__edit">
          <GameEditor
            game={game}
            match={match}
            onCancel={() => {
              if (match.phase === "finished") {
                window.location.hash = `#/guia/${encodeURIComponent(gameId)}`;
              } else {
                setEditing(false);
              }
            }}
            onSave={saveEdit}
            restartOnSave={match.phase === "finished"}
            submitLabel={match.phase === "finished" ? "Salvar e sortear novamente" : "Salvar partida"}
          />
        </section>
      ) : (
        <>
          <div className="secret-distribution__tabs" aria-label="Modo de distribuição">
            <Button
              onClick={() => { setRevealed(false); setMode("guided"); }}
              variant={mode === "guided" ? "primary" : "secondary"}
            >
              Modo guiado
            </Button>
            <Button
              onClick={() => { setRevealed(false); setMode("overview"); }}
              variant={mode === "overview" ? "primary" : "secondary"}
            >
              Visão geral
            </Button>
          </div>

          {mode === "guided" ? guidedContent : (
            <Card className="secret-distribution__overview">
              <h2>Participantes e papéis</h2>
              <p>Área privada do mestre. Não a mostre aos participantes.</p>
              <ul>
                {match.players.map((player) => (
                  <li key={player.id}>
                    <span>{player.name}</span>
                    <strong>{ROLE_LABELS[player.role]}</strong>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <div className="secret-distribution__secondary-actions">
            <ConfirmSheet
              cancelLabel="Manter sorteio"
              confirmLabel={saving ? "Sorteando…" : "Sortear novamente"}
              consequence="Os papéis atuais serão substituídos por um novo sorteio."
              onConfirm={() => void redrawMatch()}
              summary="Você está prestes a sortear todas as funções novamente."
              theme={theme}
              title="Sortear novamente?"
              trigger={<Button disabled={saving} variant="secondary">Sortear novamente</Button>}
              variant="danger"
            />
            <Button disabled={saving} onClick={() => setEditing(true)} variant="secondary">
              Editar partida
            </Button>
          </div>

          <div className="secret-distribution__start">
            <ConfirmSheet
              cancelLabel="Ficar na preparação"
              confirmLabel={saving ? "Iniciando…" : "Começar a noite 1"}
              consequence="A distribuição será fechada e a primeira noite será iniciada."
              onConfirm={() => void startNight()}
              summary="Todos receberam seus papéis?"
              theme={theme}
              title="Começar a noite 1?"
              trigger={
                <Button disabled={saving}>
                  Começar a noite 1
                </Button>
              }
            />
          </div>
        </>
      )}
    </main>
  );
}
