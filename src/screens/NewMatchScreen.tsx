import * as Dialog from "@radix-ui/react-dialog";
import { useMemo, useState, type FormEvent } from "react";
import { createGame } from "../domain/game";
import { createMatch, validateMatchSetup } from "../domain/match-setup";
import { MAX_PLAYERS, MIN_PLAYERS, ROLE_LABELS, ROLE_IDS, type RoleId } from "../domain/ruleset-v1";
import {
  INITIAL_ROLE_COUNTS,
  ROLE_DESCRIPTIONS,
  ROLE_SUMMARIES,
  ROLE_TEAMS,
} from "../content/roles";
import { saveGameAndMatch } from "../infrastructure/game-repository";
import { Button, Card } from "../ui/primitives";
import type { ThemeName } from "../ui/theme-color";
import { errorMessage } from "../app/app-helpers";

const STEPS = [
  "Partida e jogadores",
  "Cartas",
  "Duração e revisão",
  "Confirmar",
] as const;

const PLAYER_ISSUES = new Set([
  "Dê um nome para a partida.",
  `A partida deve ter entre ${MIN_PLAYERS} e ${MAX_PLAYERS} jogadores.`,
  "Informe um identificador e um nome para cada jogador.",
  "Cada jogador precisa ter um identificador único.",
]);
const DAY_DURATION_ISSUE = "A duração do dia deve ser um número inteiro entre 1 e 10 minutos.";

function getPlayerNames(value: string): string[] {
  return value.split(/\r?\n/).map((name) => name.trim()).filter(Boolean);
}

function getMaximumCount(role: RoleId): number {
  return ["cursed", "revealer", "cupid", "hooker", "mentalist", "priest"].includes(role)
    ? 1
    : MAX_PLAYERS;
}

function ValidationMessages({ messages }: { messages: readonly string[] }) {
  if (messages.length === 0) return null;

  return (
    <ul className="new-match__validation" role="alert">
      {messages.map((message) => <li key={message}>{message}</li>)}
    </ul>
  );
}

export function NewMatchScreen({ theme = "dusk" }: { theme?: ThemeName } = {}) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [playersText, setPlayersText] = useState("");
  const [roleCounts, setRoleCounts] = useState<Record<RoleId, number>>(
    () => ({ ...INITIAL_ROLE_COUNTS }),
  );
  const [dayDurationMinutes, setDayDurationMinutes] = useState(5);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const playerNames = useMemo(() => getPlayerNames(playersText), [playersText]);
  const validation = useMemo(() => validateMatchSetup({
    id: "new-match",
    name,
    players: playerNames.map((playerName, index) => ({
      id: `player-${index + 1}`,
      name: playerName,
    })),
    roleCounts,
    dayDurationMinutes,
  }), [dayDurationMinutes, name, playerNames, roleCounts]);
  const playerIssues = validation
    .filter(({ message }) => PLAYER_ISSUES.has(message))
    .map(({ message }) => message);
  const cardIssues = validation
    .filter(({ message }) => !PLAYER_ISSUES.has(message) && message !== DAY_DURATION_ISSUE)
    .map(({ message }) => message);
  const durationIssues = validation
    .filter(({ message }) => message === DAY_DURATION_ISSUE)
    .map(({ message }) => message);
  const cardTotal = Object.values(roleCounts).reduce((total, count) => total + count, 0);
  const canAdvance = step === 0
    ? playerIssues.length === 0
    : step === 1
      ? cardIssues.length === 0
      : step === 2
        ? durationIssues.length === 0
        : validation.length === 0;
  const disabledReason = step === 0
    ? playerIssues[0]
    : step === 1
      ? cardIssues[0]
      : step === 2
        ? durationIssues[0]
        : validation[0]?.message;

  function changeRoleCount(role: RoleId, amount: number) {
    setRoleCounts((current) => ({
      ...current,
      [role]: Math.max(0, Math.min(getMaximumCount(role), current[role] + amount)),
    }));
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaveError("");
    if (validation.length > 0 || saving) return;

    setSaving(true);
    try {
      const gameId = crypto.randomUUID();
      const now = new Date().toISOString();
      const players = playerNames.map((playerName) => ({
        id: crypto.randomUUID(),
        name: playerName,
      }));
      const game = createGame({ id: gameId, name, players, createdAt: now });
      const match = createMatch({
        id: game.id,
        name: game.name,
        players: game.players,
        roleCounts,
        dayDurationMinutes,
      });
      await saveGameAndMatch(game, match);
      window.location.hash = `#/distribuicao/${encodeURIComponent(game.id)}`;
    } catch (error: unknown) {
      setSaveError(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="outside-screen new-match-screen">
      <header className="outside-screen__heading">
        <div>
          <p className="outside-screen__eyebrow">PREPARAÇÃO DA MESA</p>
          <h1>Nova partida</h1>
          <p>Configure os participantes, distribua as cartas e prepare o dia.</p>
        </div>
        <a className="outside-screen__text-link" href="#/">Cancelar</a>
      </header>

      <nav aria-label="Etapas da nova partida" className="new-match__steps">
        <ol>
          {STEPS.map((label, index) => (
            <li
              aria-current={index === step ? "step" : undefined}
              className={index === step ? "is-current" : index < step ? "is-complete" : ""}
              key={label}
            >
              <span>{index + 1}</span>
              {label}
            </li>
          ))}
        </ol>
      </nav>

      <form className="new-match__form" onSubmit={handleCreate}>
        {step === 0 && (
          <section aria-labelledby="new-match-step-title" className="new-match__step">
            <h2 id="new-match-step-title">Partida e jogadores</h2>
            <label className="new-match__field" htmlFor="new-match-name">
              <span>Nome da partida</span>
              <input
                autoComplete="off"
                id="new-match-name"
                maxLength={60}
                onChange={(event) => setName(event.currentTarget.value)}
                placeholder="Ex.: Noite na Vila"
                value={name}
              />
            </label>
            <label className="new-match__field" htmlFor="new-match-players">
              <span>Participantes</span>
              <span className="new-match__hint">
                Cole um nome por linha ou digite a lista. Linhas vazias são ignoradas.
              </span>
              <textarea
                id="new-match-players"
                onChange={(event) => setPlayersText(event.currentTarget.value)}
                placeholder={"Ana\nBruno\nCamila"}
                rows={8}
                value={playersText}
              />
            </label>
            <p aria-live="polite" className="new-match__count">
              {playerNames.length}/{MAX_PLAYERS} participantes
              {playerNames.length < MIN_PLAYERS && ` · mínimo ${MIN_PLAYERS}`}
            </p>
            <ValidationMessages messages={playerIssues} />
          </section>
        )}

        {step === 1 && (
          <section aria-labelledby="new-match-step-title" className="new-match__step">
            <h2 id="new-match-step-title">Cartas por função</h2>
            <p className="new-match__hint">
              Escolha uma carta para cada participante. As regras da partida são validadas
              conforme você ajusta a composição.
            </p>
            <p aria-live="polite" className={`new-match__total${cardTotal === playerNames.length ? " is-balanced" : " is-unbalanced"}`}>
              {cardTotal} cartas para {playerNames.length} participantes
            </p>
            {ROLE_TEAMS.map((team) => (
              <fieldset className="new-match__team" key={team.id}>
                <legend>{team.label}</legend>
                <div className="new-match__roles">
                  {team.roles.map((role) => {
                    const count = roleCounts[role];
                    const maxCount = getMaximumCount(role);
                    return (
                      <Card className="new-match__role" key={role}>
                        <div className="new-match__role-copy">
                          <h3>{ROLE_LABELS[role]}</h3>
                          <p>{ROLE_SUMMARIES[role]}</p>
                          <Dialog.Root>
                            <Dialog.Trigger asChild>
                              <Button
                                aria-label={`Informações sobre ${ROLE_LABELS[role]}`}
                                className="new-match__role-info"
                                variant="tertiary"
                              >
                                Sobre esta função
                              </Button>
                            </Dialog.Trigger>
                            <Dialog.Portal>
                              <div className="ui-dialog-portal" data-theme={theme}>
                                <Dialog.Overlay className="ui-dialog-overlay" />
                                <Dialog.Content className="new-match__role-sheet">
                                  <Dialog.Title>{ROLE_LABELS[role]}</Dialog.Title>
                                  <Dialog.Description>
                                    {ROLE_DESCRIPTIONS[role]}
                                  </Dialog.Description>
                                  <Dialog.Close asChild>
                                    <Button variant="secondary">Fechar</Button>
                                  </Dialog.Close>
                                </Dialog.Content>
                              </div>
                            </Dialog.Portal>
                          </Dialog.Root>
                        </div>
                        <div aria-label={`Quantidade de ${ROLE_LABELS[role]}`} className="new-match__stepper">
                          <Button
                            aria-label={`Remover carta de ${ROLE_LABELS[role]}`}
                            className="new-match__stepper-button"
                            disabled={count === 0}
                            onClick={() => changeRoleCount(role, -1)}
                            variant="secondary"
                          >
                            −
                          </Button>
                          <output aria-live="polite">{count}</output>
                          <Button
                            aria-label={`Adicionar carta de ${ROLE_LABELS[role]}`}
                            className="new-match__stepper-button"
                            disabled={count >= maxCount}
                            onClick={() => changeRoleCount(role, 1)}
                            variant="secondary"
                          >
                            +
                          </Button>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </fieldset>
            ))}
            <ValidationMessages messages={cardIssues} />
          </section>
        )}

        {step === 2 && (
          <section aria-labelledby="new-match-step-title" className="new-match__step">
            <h2 id="new-match-step-title">Duração do dia e revisão</h2>
            <label className="new-match__field" htmlFor="new-match-duration">
              <span>Duração da discussão</span>
              <span className="new-match__hint">Escolha de 1 a 10 minutos.</span>
              <select
                id="new-match-duration"
                onChange={(event) => setDayDurationMinutes(Number(event.currentTarget.value))}
                value={dayDurationMinutes}
              >
                {Array.from({ length: 10 }, (_, index) => index + 1).map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {minutes} {minutes === 1 ? "minuto" : "minutos"}
                  </option>
                ))}
              </select>
            </label>
            <Card className="new-match__review">
              <h3>Resumo da configuração</h3>
              <dl>
                <div><dt>Partida</dt><dd>{name.trim() || "Sem nome"}</dd></div>
                <div><dt>Participantes</dt><dd>{playerNames.length}</dd></div>
                <div><dt>Cartas</dt><dd>{cardTotal}</dd></div>
                <div><dt>Duração do dia</dt><dd>{dayDurationMinutes} min</dd></div>
              </dl>
              <ul>
                {ROLE_IDS.filter((role) => roleCounts[role] > 0).map((role) => (
                  <li key={role}>{ROLE_LABELS[role]}: {roleCounts[role]}</li>
                ))}
              </ul>
            </Card>
            <ValidationMessages messages={durationIssues} />
          </section>
        )}

        {step === 3 && (
          <section aria-labelledby="new-match-step-title" className="new-match__step">
            <h2 id="new-match-step-title">Confirmar nova partida</h2>
            <p>Confira a configuração antes de salvar a partida neste dispositivo.</p>
            <Card className="new-match__review">
              <h3>{name.trim() || "Sem nome"}</h3>
              <p>{playerNames.length} participantes · {dayDurationMinutes} min de discussão</p>
              <ul>
                {ROLE_IDS.filter((role) => roleCounts[role] > 0).map((role) => (
                  <li key={role}>{ROLE_LABELS[role]}: {roleCounts[role]}</li>
                ))}
              </ul>
            </Card>
            {saveError && <p className="outside-screen__error-message" role="alert">{saveError}</p>}
            <ValidationMessages messages={validation.map(({ message }) => message)} />
          </section>
        )}

        <div className="new-match__actions">
          {step > 0 ? (
            <Button
              disabled={saving}
              onClick={() => {
                setSaveError("");
                setStep((current) => current - 1);
              }}
              variant="secondary"
            >
              Voltar
            </Button>
          ) : <span />}
          {step < STEPS.length - 1 ? (
            <Button
              disabled={!canAdvance}
              disabledReason={disabledReason}
              onClick={() => setStep((current) => current + 1)}
            >
              Continuar
            </Button>
          ) : (
            <Button
              disabled={!canAdvance}
              disabledReason={disabledReason}
              loading={saving}
              type="submit"
            >
              Criar partida
            </Button>
          )}
        </div>
      </form>
    </main>
  );
}
