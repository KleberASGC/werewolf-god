import { useMemo, useState } from "react";
import { deleteGame } from "../infrastructure/game-repository";
import { ConfirmSheet } from "../ui/feedback-components";
import { Button, Card } from "../ui/primitives";
import { errorMessage } from "../app/app-helpers";
import { formatMatchPhase, formatUpdatedAt } from "./screen-format";
import { useLibraryData } from "./useLibraryData";

function routeToPrepared(gameId: string): string {
  return `#/distribuicao/${encodeURIComponent(gameId)}`;
}

export function LibraryScreen() {
  const { items, status, error, retry, remove } = useLibraryData();
  const [query, setQuery] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");

  const filteredItems = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("pt-BR");
    if (!needle) return items;
    return items.filter(({ game }) =>
      game.name.toLocaleLowerCase("pt-BR").includes(needle) ||
      game.players.some(({ name }) => name.toLocaleLowerCase("pt-BR").includes(needle)),
    );
  }, [items, query]);

  async function confirmDelete(gameId: string, gameName: string) {
    setActionError("");
    setNotice("");
    setDeletingId(gameId);
    try {
      await deleteGame(gameId);
      remove(gameId);
      setNotice(`“${gameName}” e seu progresso foram excluídos deste dispositivo.`);
    } catch (deleteError: unknown) {
      setActionError(errorMessage(deleteError));
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <main className="outside-screen library-screen">
      <header className="outside-screen__heading">
        <div>
          <p className="outside-screen__eyebrow">PARTIDAS SALVAS NESTE DISPOSITIVO</p>
          <h1>Biblioteca</h1>
          <p>Retome uma mesa, continue sua preparação ou remova dados que não precisa mais.</p>
        </div>
        <a
          className="outside-screen__link-button outside-screen__link-button--primary"
          href="#/nova"
        >
          Nova partida
        </a>
      </header>

      {status === "loading" && (
        <p className="outside-screen__status" role="status">Carregando biblioteca…</p>
      )}
      {status === "error" && (
        <Card className="outside-screen__error" role="alert">
          <h2>Não foi possível carregar a Biblioteca</h2>
          <p>{error}</p>
          <Button onClick={retry} variant="secondary">Tentar novamente</Button>
        </Card>
      )}
      {actionError && <p className="outside-screen__error-message" role="alert">{actionError}</p>}
      {notice && <p className="outside-screen__notice" role="status">{notice}</p>}

      {status === "ready" && (
        <>
          <label className="library-search">
            <span>Buscar por partida ou participante</span>
            <input
              onChange={(event) => setQuery(event.currentTarget.value)}
              placeholder="Ex.: Noite na Vila"
              type="search"
              value={query}
            />
          </label>

          {items.length === 0 ? (
            <Card className="outside-screen__empty">
              <h2>Nenhuma partida por aqui.</h2>
              <p>Crie uma nova mesa para começar, ou importe um backup pela tela de Backup.</p>
              <a className="outside-screen__text-link" href="#/nova">Criar partida</a>
            </Card>
          ) : filteredItems.length === 0 ? (
            <Card className="outside-screen__empty">
              <h2>Nenhuma partida encontrada.</h2>
              <p>Tente buscar por outro nome de partida ou participante.</p>
            </Card>
          ) : (
            <ul className="library-list">
              {filteredItems.map(({ game, summary }) => {
                const isDeleting = deletingId === game.id;
                const hasIncompatibleProgress = summary.hasProgress && summary.phase === "incompatible";

                return (
                  <li key={game.id}>
                    <Card className="library-card">
                      <div className="library-card__details">
                        <div className="library-card__title-row">
                          <h2>{game.name}</h2>
                          <span className={`library-card__phase${hasIncompatibleProgress ? " library-card__phase--warning" : ""}`}>
                            {formatMatchPhase(summary.hasProgress ? summary.phase : "prepared", summary.round, !summary.hasProgress)}
                          </span>
                        </div>
                        <p>{game.players.length} participantes</p>
                        <p className="outside-screen__muted">
                          Atualizada {formatUpdatedAt(summary.updatedAt)}
                        </p>
                        {hasIncompatibleProgress && (
                          <p className="library-card__warning" role="alert">
                            O progresso usa dados ou regras incompatíveis e não pode ser retomado.
                          </p>
                        )}
                      </div>
                      <div className="library-card__actions">
                        {!hasIncompatibleProgress && (
                          <a
                            className="outside-screen__link-button outside-screen__link-button--primary"
                            href={summary.hasProgress
                              ? summary.phase === "prepared"
                                ? routeToPrepared(game.id)
                                : `#/guia/${encodeURIComponent(game.id)}`
                              : routeToPrepared(game.id)}
                          >
                            {summary.hasProgress
                              ? summary.phase === "finished" ? "Ver resumo" : "Retomar"
                              : "Preparar"}
                          </a>
                        )}
                        {(!summary.hasProgress || summary.phase === "prepared") && (
                          <a
                            className="outside-screen__text-link"
                            href={routeToPrepared(game.id)}
                          >
                            Editar cadastro
                          </a>
                        )}
                        <ConfirmSheet
                          cancelLabel="Manter partida"
                          confirmLabel={isDeleting ? "Excluindo…" : "Excluir"}
                          consequence="O cadastro e o progresso salvo desta partida serão removidos deste dispositivo."
                          onConfirm={() => void confirmDelete(game.id, game.name)}
                          summary={`Você está prestes a excluir “${game.name}”, com ${game.players.length} participantes.`}
                          title="Excluir partida?"
                          trigger={
                            <Button disabled={deletingId !== null} variant="tertiary">
                              Excluir
                            </Button>
                          }
                          variant="danger"
                        />
                      </div>
                    </Card>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </main>
  );
}
