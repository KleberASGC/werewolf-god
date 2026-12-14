import { useEffect, useState } from "react";
import type { Game } from "../domain/game";
import {
  listGames,
  listMatchSummaries,
  type MatchSummary,
} from "../infrastructure/game-repository";
import { errorMessage } from "../app/app-helpers";

export interface LibraryItem {
  game: Game;
  summary: MatchSummary;
}

type LoadStatus = "loading" | "ready" | "error";

export function useLibraryData() {
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [status, setStatus] = useState<LoadStatus>("loading");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setStatus("loading");
    setError("");

    Promise.all([listGames(), listMatchSummaries()])
      .then(([games, summaries]) => {
        const summaryByGameId = new Map(summaries.map((summary) => [summary.gameId, summary]));
        const loadedItems = games.map((game) => {
          const summary = summaryByGameId.get(game.id);
          if (!summary) {
            throw new Error("Não foi possível carregar o resumo de uma partida salva.");
          }
          return { game, summary };
        });
        if (active) {
          setItems(loadedItems);
          setStatus("ready");
        }
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(errorMessage(loadError));
          setStatus("error");
        }
      });

    return () => {
      active = false;
    };
  }, [attempt]);

  return {
    items,
    status,
    error,
    retry: () => setAttempt((current) => current + 1),
    remove: (gameId: string) =>
      setItems((current) => current.filter(({ game }) => game.id !== gameId)),
  };
}
