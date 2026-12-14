import { useState } from "react";
import { Menu } from "lucide-react";
import type { MatchState } from "../domain/match";
import { ROLE_LABELS } from "../domain/ruleset-v1";
import { ConfirmSheet } from "../ui/feedback-components";
import { Button, Card } from "../ui/primitives";
import type { ThemeName } from "../ui/theme-color";
import { describeHistoryEntry } from "./renderers/guide-renderers";

interface GuideMenuProps {
  match: MatchState;
  onRestart: () => void;
  onExit: () => void;
  restartDisabled: boolean;
  theme: ThemeName;
}

export function GuideMenu({ match, onRestart, onExit, restartDisabled, theme }: GuideMenuProps) {
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState<"history" | "table" | null>(null);

  function close() {
    setOpen(false);
    setPanel(null);
  }

  return (
    <>
      <Button
        aria-expanded={open}
        aria-label="Abrir menu da partida"
        onClick={() => setOpen((current) => !current)}
        variant="tertiary"
      >
        <Menu aria-hidden="true" size={20} />
      </Button>
      {open && (
        <aside className="guide-menu" aria-label="Menu da partida">
          <div className="guide-menu__header">
            <h2>Menu da partida</h2>
            <Button onClick={close} variant="tertiary">Fechar</Button>
          </div>
          <div className="guide-menu__actions">
            <Button onClick={() => setPanel("history")} variant="secondary">Histórico</Button>
            <Button onClick={() => setPanel("table")} variant="secondary">Mesa</Button>
            <ConfirmSheet
              trigger={<Button disabled={restartDisabled} variant="danger">Reiniciar partida</Button>}
              title="Reiniciar partida?"
              summary="A partida voltará à distribuição secreta, sem ações ou mortes."
              consequence="O progresso atual será substituído e não poderá ser recuperado sem um backup."
              confirmLabel="Reiniciar"
              cancelLabel="Manter partida"
              variant="danger"
              theme={theme}
              onConfirm={() => { onRestart(); close(); }}
            />
          </div>
          {panel === "history" && (
            <Card className="guide-menu__panel">
              <h3>Histórico privado</h3>
              {match.history.length === 0 ? <p>Nenhum acontecimento registrado.</p> : (
                <ol>
                  {match.history.map((entry, index) => (
                    <li key={`${entry.round}-${entry.type}-${index}`}>
                      {describeHistoryEntry(match, entry)}
                    </li>
                  ))}
                </ol>
              )}
            </Card>
          )}
          {panel === "table" && (
            <Card className="guide-menu__panel">
              <h3>Mesa</h3>
              <ul>
                {match.players.map((player) => (
                  <li key={player.id}>
                    <span>{player.name}</span>
                    <span className={`guide-menu__status guide-menu__status--${player.status}`}>
                      {player.status === "alive" ? "vivo" : player.status === "dead" ? "morto" : "exilado"}
                    </span>
                    <details>
                      <summary>ver papel</summary>
                      <span>{ROLE_LABELS[player.role]}</span>
                    </details>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <Button onClick={() => { close(); onExit(); }} variant="tertiary">Voltar à Biblioteca</Button>
        </aside>
      )}
    </>
  );
}
