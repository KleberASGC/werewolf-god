import { Button, Card } from "../ui/primitives";
import { useLibraryData } from "./useLibraryData";
import { formatMatchPhase, formatUpdatedAt } from "./screen-format";

export function HomeScreen() {
  const { items, status, error, retry } = useLibraryData();
  const latestMatch = items.find(({ summary }) =>
    summary.hasProgress && summary.phase !== "finished" && summary.phase !== "incompatible",
  );

  return (
    <main className="outside-screen home-screen">
      <header className="home-screen__intro">
        <p className="outside-screen__eyebrow">WEREWOLF MODERATOR</p>
        <h1>A vila espera<br /><em>por sua história.</em></h1>
        <p>
          Prepare sua mesa e conduza cada fase com discrição. Informações secretas
          ficam somente na tela privada do mestre.
        </p>
      </header>

      {status === "loading" && (
        <p className="outside-screen__status" role="status">Carregando suas partidas…</p>
      )}
      {status === "error" && (
        <Card className="outside-screen__error" role="alert">
          <h2>Não foi possível carregar suas partidas</h2>
          <p>{error}</p>
          <Button onClick={retry} variant="secondary">Tentar novamente</Button>
        </Card>
      )}
      {status === "ready" && items.some(({ summary }) => summary.phase === "incompatible") && (
        <Card className="outside-screen__error" role="alert">
          <p>Uma partida tem progresso incompatível e não pode ser retomada.</p>
          <a className="outside-screen__text-link" href="#/backup">Exportar backup</a>
        </Card>
      )}

      {status === "ready" && latestMatch ? (
        <Card className="home-resume-card">
          <div className="home-resume-card__copy">
            <p className="outside-screen__eyebrow">CONTINUAR DE ONDE PAROU</p>
            <h2>{latestMatch.game.name}</h2>
            <p>
              {formatMatchPhase(latestMatch.summary.phase, latestMatch.summary.round)}
              {" · "}{latestMatch.game.players.length} participantes
            </p>
            <p className="outside-screen__muted">
              Atualizada {formatUpdatedAt(latestMatch.summary.updatedAt)}
            </p>
          </div>
          <a
            className="outside-screen__link-button outside-screen__link-button--primary"
            href={`#/${latestMatch.summary.phase === "prepared" ? "distribuicao" : "guia"}/${encodeURIComponent(latestMatch.game.id)}`}
          >
            Continuar partida
          </a>
        </Card>
      ) : status === "ready" ? (
        <Card className="home-resume-card home-resume-card--empty">
          <div className="home-resume-card__copy">
            <p className="outside-screen__eyebrow">SUA MESA</p>
            <h2>{items.length === 0 ? "Tudo começa com uma nova partida." : "Nenhuma partida em andamento."}</h2>
            <p>
              {items.length === 0
                ? "Crie sua primeira mesa ou explore as partidas já salvas neste dispositivo."
                : "Partidas concluídas continuam disponíveis na Biblioteca."}
            </p>
          </div>
          <a
            className="outside-screen__link-button outside-screen__link-button--primary"
            href="#/nova"
          >
            Nova partida
          </a>
        </Card>
      ) : null}

      <nav aria-label="Atalhos" className="home-shortcuts">
        <a className="home-shortcuts__link" href="#/biblioteca">Biblioteca</a>
        <a className="home-shortcuts__link" href="#/personagens">Personagens</a>
        <a className="home-shortcuts__link" href="#/backup">Backup e importação</a>
      </nav>
    </main>
  );
}
