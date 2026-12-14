import { lazy, Suspense, useEffect, useState } from "react";
import type { MatchState } from "../domain/match";
import { getMatch } from "../infrastructure/game-repository";
import { Button, Card } from "../ui/primitives";
import { errorMessage } from "../app/app-helpers";

const GuidePlayer = lazy(async () => {
  const module = await import("../guide/GuidePlayer");
  return { default: module.GuidePlayer };
});

export function GuideRoute({ gameId }: { gameId: string }) {
  const [match, setMatch] = useState<MatchState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setMatch(null);

    getMatch(gameId)
      .then((savedMatch) => {
        if (!active) return;
        if (!savedMatch) {
          setError("Esta partida ainda não tem progresso salvo para retomar.");
          return;
        }
        setMatch(savedMatch);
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
  }, [attempt, gameId]);

  if (match) {
    return (
      <Suspense fallback={
        <main className="outside-screen route-state">
          <h1>Guia da partida</h1>
          <p className="outside-screen__status" role="status">Abrindo o guia…</p>
        </main>
      }>
        <GuidePlayer initialMatch={match} key={gameId} />
      </Suspense>
    );
  }

  return (
    <main className="outside-screen route-state">
      <p className="outside-screen__eyebrow">PARTIDA</p>
      <h1>Guia da partida</h1>
      <p>Identificador: <code>{gameId}</code></p>
      {loading ? (
        <p className="outside-screen__status" role="status">Carregando progresso salvo…</p>
      ) : (
        <Card className={error ? "outside-screen__error" : "outside-screen__empty"}>
          <h2>{error ? "Não foi possível abrir esta partida" : "Partida indisponível"}</h2>
          <p role={error ? "alert" : undefined}>{error || "Não há progresso disponível para este cadastro."}</p>
          {error && <Button onClick={() => setAttempt((current) => current + 1)} variant="secondary">Tentar novamente</Button>}
          {error && <a className="outside-screen__text-link" href="#/backup">Abrir backup e importação</a>}
          <a className="outside-screen__text-link" href="#/biblioteca">Voltar à Biblioteca</a>
        </Card>
      )}
    </main>
  );
}
