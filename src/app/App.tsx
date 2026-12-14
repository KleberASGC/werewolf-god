import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { version as packageVersion, codename as releaseCodename } from "../../package.json";
import {
  awakenCursed,
  continueAfterMentalistResult,
  continueAfterSeerResult,
  endDiscussion,
  isVotingDecided,
  pauseDiscussion,
  recordVote,
  resolveNight,
  resolveVoting,
  resumeDiscussion,
  reviseNightAction,
  startDiscussion,
  startMatch,
  startNextNight,
  startVoting,
  skipVoting,
  submitNightCall,
} from "../domain/match-engine";
import type {
  MatchPlayer,
  MatchState,
  NightAction,
  VoteChoice,
  VoteHistoryEntry,
} from "../domain/match";
import { createMatch, type PlayerInput } from "../domain/match-setup";
import { describeNightCall, type NightCallSlotId } from "../domain/night-calls";
import { getLatestNight, getSeerResult, getSilencedPlayerId } from "../domain/match-selectors";
import {
  ROLE_IDS,
  ROLE_LABELS,
  type NightRole,
  type RoleId,
} from "../domain/ruleset-v1";
import { createGame, type Game } from "../domain/game";
import {
  createBackup,
  deleteGame,
  getMatch,
  importBackup,
  listGames,
  parseBackup,
  saveGame,
  saveGameAndMatch,
  saveMatch,
} from "../infrastructure/game-repository";
import { INITIAL_ROLE_COUNTS, ROLE_FACTIONS, ROLE_MORE_INFO, ROLE_SUMMARIES } from "../content/roles";
import { RoleIllustration } from "../ui/RoleEmblem";
import { errorMessage, getRoleCounts, playerName } from "./app-helpers";
import { GameEditor } from "./GameEditor";
import { PlayerRoster } from "./PlayerRoster";
import { RoleCountGroups } from "./RoleCountGroups";
import { VoteOutcome } from "./VoteOutcome";
import { useMatchSession } from "./use-match-session";

const RELEASE_LABEL = `v${packageVersion} · ${releaseCodename}`;

function makeMatch(game: Game, roleCounts: Record<RoleId, number>, dayDurationMinutes: number) {
  return createMatch({
    id: game.id,
    name: game.name,
    players: game.players,
    roleCounts,
    dayDurationMinutes,
  });
}

function formatVoteAnnouncement(match: MatchState, entry?: VoteHistoryEntry): string {
  if (!entry || entry.outcome !== "exiled" || !entry.exiledPlayerId) {
    return "a votação foi anulada; ninguém saiu da partida.";
  }
  const departedPlayerIds = [
    entry.exiledPlayerId,
    ...(entry.linkedEliminatedPlayerIds ?? []),
  ];
  return `${departedPlayerIds.map((id) => playerName(match, id)).join(", ")} ${
    departedPlayerIds.length === 1 ? "saiu" : "saíram"
  } da partida. Não revele os papéis.`;
}

function formatNightAction(match: MatchState, action: NightAction): string {
  switch (action.kind) {
    case "werewolf-attack":
      return `Ataque: ${playerName(match, action.targetId)}`;
    case "bodyguard-protect":
      return `Proteção: ${playerName(match, action.targetId)}`;
    case "seer-investigate":
      return `Investigação: ${playerName(match, action.targetId)}`;
    case "revealer-denounce":
      return `Denúncia: ${playerName(match, action.targetId)}`;
    case "spellcaster-silence":
      return `Silenciamento: ${playerName(match, action.targetId)}`;
    case "hooker-sleep":
      return `Dormiu com ${playerName(match, action.targetId)}`;
    case "cupid-link":
      return `Vínculo: ${playerName(match, action.firstTargetId)} e ${playerName(match, action.secondTargetId)}`;
    case "mentalist-compare":
      return `Comparação: ${playerName(match, action.firstTargetId)} e ${playerName(match, action.secondTargetId)}`;
    case "priest-protect":
      return `Proteção soberana: ${playerName(match, action.targetId)}`;
    case "witch":
      return [
        action.protectTargetId
          ? `protegeu ${playerName(match, action.protectTargetId)}`
          : "",
        action.eliminateTargetId
          ? `eliminou ${playerName(match, action.eliminateTargetId)}`
          : "",
      ].filter(Boolean).join(" e ") || "Nenhum poder usado";
  }
}

function PlayerPicker({
  id,
  label,
  players,
  isAllowed,
  disabled = false,
  required = true,
  unavailableReason,
  value,
  onChange,
  toggleSelectedOff = false,
}: {
  id: string;
  label: string;
  players: MatchPlayer[];
  isAllowed: (player: MatchPlayer) => boolean;
  disabled?: boolean;
  required?: boolean;
  unavailableReason: (player: MatchPlayer) => string;
  value: string;
  onChange: (value: string) => void;
  toggleSelectedOff?: boolean;
}) {
  return (
    <fieldset className="player-picker">
      <legend>{label}</legend>
      <div className="player-choice-grid">
        {players.map((player) => {
          const allowed = !disabled && isAllowed(player);
          return (
            <label
              className={`player-choice${allowed ? "" : " unavailable"}${value === player.id ? " selected" : ""}`}
              key={player.id}
              title={allowed ? player.name : unavailableReason(player)}
            >
              <input
                checked={value === player.id}
                disabled={!allowed}
                name={id}
                onChange={() => onChange(toggleSelectedOff && value === player.id ? "" : player.id)}
                required={required && allowed}
                type={toggleSelectedOff ? "checkbox" : "radio"}
                value={player.id}
              />
              <span className="player-choice-name">{player.name}</span>
              <span className="player-choice-status">
                {player.status === "alive"
                  ? allowed
                    ? "Disponível"
                    : unavailableReason(player)
                  : player.status === "dead" ? "Morto" : "Exilado"}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function NightActionForm({
  match,
  role,
  initialAction,
  onSubmit,
  onCancel,
  submitLabel,
}: {
  match: MatchState;
  role: NightRole;
  initialAction?: NightAction;
  onSubmit: (action?: NightAction) => void;
  onCancel?: () => void;
  submitLabel: string;
}) {
  const action = initialAction;
  const [targetId, setTargetId] = useState(
    action?.kind === "cupid-link" || action?.kind === "mentalist-compare"
      ? action.firstTargetId
      : action && "targetId" in action ? action.targetId : "",
  );
  const [secondTargetId, setSecondTargetId] = useState(
    action?.kind === "cupid-link" || action?.kind === "mentalist-compare"
      ? action.secondTargetId
      : "",
  );
  const [protectTargetId, setProtectTargetId] = useState(
    action?.kind === "witch" ? action.protectTargetId ?? "" : "",
  );
  const [eliminateTargetId, setEliminateTargetId] = useState(
    action?.kind === "witch" ? action.eliminateTargetId ?? "" : "",
  );
  const [error, setError] = useState("");

  const description = describeNightCall(match, role, {
    target: targetId,
    first: targetId,
    second: secondTargetId,
    protect: protectTargetId,
    eliminate: eliminateTargetId,
  });

  function findSlot(slotId: NightCallSlotId) {
    return description.slots.find((slot) => slot.id === slotId);
  }

  function slotPicker(slotId: NightCallSlotId) {
    const options = findSlot(slotId)?.options ?? [];
    return {
      isAllowed: (player: MatchPlayer) =>
        options.some((option) => option.playerId === player.id && option.allowed),
      unavailableReason: (player: MatchPlayer) =>
        options.find((option) => option.playerId === player.id)?.reason ?? "Indisponível",
    };
  }

  function slotHasAllowedTarget(slotId: NightCallSlotId): boolean {
    return findSlot(slotId)?.options.some((option) => option.allowed) ?? false;
  }

  function isSlotExhausted(slotId: NightCallSlotId): boolean {
    return findSlot(slotId)?.exhausted === true;
  }

  function submitAction(nextAction?: NightAction) {
    setError("");
    try {
      onSubmit(nextAction);
    } catch (submitError: unknown) {
      setError(errorMessage(submitError));
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    let nextAction: NightAction | undefined;
    if (role === "witch") {
      if (protectTargetId || eliminateTargetId) {
        nextAction = {
          kind: "witch",
          ...(protectTargetId ? { protectTargetId } : {}),
          ...(eliminateTargetId ? { eliminateTargetId } : {}),
        };
      }
    } else if (role === "werewolf") {
      nextAction = { kind: "werewolf-attack", targetId };
    } else if (role === "bodyguard") {
      nextAction = { kind: "bodyguard-protect", targetId };
    } else if (role === "seer") {
      nextAction = { kind: "seer-investigate", targetId };
    } else if (role === "revealer") {
      nextAction = { kind: "revealer-denounce", targetId };
    } else if (role === "cupid") {
      nextAction = {
        kind: "cupid-link",
        firstTargetId: targetId,
        secondTargetId,
      };
    } else if (role === "hooker") {
      nextAction = { kind: "hooker-sleep", targetId };
    } else if (role === "mentalist") {
      nextAction = {
        kind: "mentalist-compare",
        firstTargetId: targetId,
        secondTargetId,
      };
    } else if (role === "priest") {
      nextAction = { kind: "priest-protect", targetId };
    } else {
      nextAction = { kind: "spellcaster-silence", targetId };
    }

    submitAction(nextAction);
  }

  if (role === "witch" && match.players.some(
    (player) => player.role === role && player.status === "alive",
  )) {
    return (
      <form className="action-form" onSubmit={handleSubmit}>
        <p className="field-hint">
          Os usos são compartilhados e opcionais. Deixe sem selecionar para não usar o poder.
        </p>
        <PlayerPicker
          id="witch-protect-target"
          label={`Proteção${isSlotExhausted("protect") ? " (já usada)" : ""}`}
          {...slotPicker("protect")}
          onChange={(id) => {
            setProtectTargetId(id);
            if (id === eliminateTargetId) setEliminateTargetId("");
          }}
          disabled={isSlotExhausted("protect")}
          players={match.players}
          required={false}
          toggleSelectedOff
          value={protectTargetId}
        />
        {protectTargetId && !isSlotExhausted("protect") && (
          <button className="text-button clear-target" onClick={() => setProtectTargetId("")} type="button">
            Não usar proteção
          </button>
        )}
        <PlayerPicker
          id="witch-eliminate-target"
          label={`Eliminação${isSlotExhausted("eliminate") ? " (já usada)" : ""}`}
          {...slotPicker("eliminate")}
          onChange={(id) => {
            setEliminateTargetId(id);
            if (id === protectTargetId) setProtectTargetId("");
          }}
          disabled={isSlotExhausted("eliminate")}
          players={match.players}
          required={false}
          toggleSelectedOff
          value={eliminateTargetId}
        />
        {eliminateTargetId && !isSlotExhausted("eliminate") && (
          <button className="text-button clear-target" onClick={() => setEliminateTargetId("")} type="button">
            Não usar eliminação
          </button>
        )}
        {error && <p className="message error-message" role="alert">{error}</p>}
        <div className="button-row">
          <button className="primary-button" type="submit">{submitLabel}</button>
          {onCancel && <button className="secondary-button" onClick={onCancel} type="button">Cancelar</button>}
        </div>
      </form>
    );
  }

  if (role === "mentalist" || role === "cupid") {
    const isCupid = role === "cupid";
    return (
      <form className="action-form" onSubmit={handleSubmit}>
        <p className="field-hint">
          {isCupid
            ? "Escolha duas pessoas diferentes, podendo incluir o próprio Cupido. O Cupido e o mestre conhecem o par; não informe os jogadores conectados."
            : "Escolha dois jogadores vivos e diferentes. O Mentalista não pode escolher a si mesmo."}
        </p>
        <PlayerPicker
          id={isCupid ? "cupid-first-target" : "mentalist-first-target"}
          label={isCupid ? "Primeiro jogador conectado" : "Primeiro jogador comparado"}
          {...slotPicker("first")}
          onChange={(id) => {
            setTargetId(id);
            if (id === secondTargetId) setSecondTargetId("");
          }}
          players={match.players}
          value={targetId}
        />
        <PlayerPicker
          id={isCupid ? "cupid-second-target" : "mentalist-second-target"}
          label={isCupid ? "Segundo jogador conectado" : "Segundo jogador comparado"}
          {...slotPicker("second")}
          onChange={setSecondTargetId}
          players={match.players}
          value={secondTargetId}
        />
        {error && <p className="message error-message" role="alert">{error}</p>}
        <div className="button-row">
          <button
            className="primary-button"
            disabled={!slotHasAllowedTarget("second")}
            type="submit"
          >
            {submitLabel}
          </button>
          {onCancel && <button className="secondary-button" onClick={onCancel} type="button">Cancelar</button>}
        </div>
      </form>
    );
  }

  const targetLabel = role === "werewolf"
    ? "Vítima escolhida pelo grupo"
    : role === "bodyguard"
      ? "Pessoa protegida"
      : role === "seer"
        ? "Pessoa investigada"
        : role === "revealer"
          ? "Pessoa denunciada"
          : role === "spellcaster"
            ? "Pessoa silenciada no dia seguinte"
            : role === "priest"
              ? "Pessoa protegida pelo Padre"
              : "Pessoa com quem a Quenga dormirá";

  return (
    <form className="action-form" onSubmit={handleSubmit}>
      {role === "spellcaster" && (
        <p className="field-hint">
          Depois de registrar a escolha, aproxime-se sem fazer barulho e toque no ombro do alvo.
          A pessoa continua votando, mas não pode falar até o fim da votação.
        </p>
      )}
      {role === "revealer" && (
        <p className="field-hint">
          A denúncia é opcional. Se o alvo não for Lobisomem, o Denunciador será eliminado, salvo se estiver protegido.
        </p>
      )}
      {role === "hooker" && (
        <p className="field-hint">
          A escolha é opcional. Se escolher alguém que não seja Lobisomem, o ataque dos Lobisomens contra você é evitado.
        </p>
      )}
      {role === "priest" && (
        <p className="field-hint">
          A proteção é opcional e só pode ser usada uma vez por partida. O alvo não pode ser eliminado durante esta noite.
        </p>
      )}
      {!slotHasAllowedTarget("target") && (
        <p className="message error-message" role="alert">
          Não há alvo válido disponível para esta chamada.
        </p>
      )}
      <PlayerPicker
        id="night-target"
        label={targetLabel}
        {...slotPicker("target")}
        onChange={setTargetId}
        players={match.players}
        value={targetId}
      />
      {error && <p className="message error-message" role="alert">{error}</p>}
      <div className="button-row">
        {role === "revealer" && (
          <button className="secondary-button" onClick={() => submitAction()} type="button">
            Não denunciar esta noite
          </button>
        )}
        {role === "hooker" && (
          <button className="secondary-button" onClick={() => submitAction()} type="button">
            Não dormir com ninguém esta noite
          </button>
        )}
        {role === "priest" && (
          <button className="secondary-button" onClick={() => submitAction()} type="button">
            Não usar proteção esta noite
          </button>
        )}
        <button className="primary-button" disabled={!slotHasAllowedTarget("target")} type="submit">
          {submitLabel}
        </button>
        {onCancel && <button className="secondary-button" onClick={onCancel} type="button">Cancelar</button>}
      </div>
    </form>
  );
}

function MasterConsole({
  initialMatch,
  initialGame,
  onReplay,
  onEditPrepared,
  onExit,
}: {
  initialMatch: MatchState;
  initialGame: Game;
  onReplay: (game: Game, roleCounts: Record<RoleId, number>) => Promise<void>;
  onEditPrepared: (
    game: Game,
    roleCounts: Record<RoleId, number>,
    restart: boolean,
    currentMatch: MatchState,
  ) => Promise<MatchState>;
  onExit: () => void;
}) {
  const {
    match,
    replaceMatch,
    transition,
    persist,
    error,
    setError,
    storageStatus,
    storageError,
    now,
  } = useMatchSession(initialMatch);
  const [editingRole, setEditingRole] = useState<NightRole | null>(null);
  const [editingReplay, setEditingReplay] = useState(false);
  const [editingPreparation, setEditingPreparation] = useState(false);
  const [voteChoice, setVoteChoice] = useState("");

  function handleNightAction(role: NightRole, action?: NightAction, revise = false) {
    const succeeded = transition((current) =>
      revise
        ? reviseNightAction(current, role, action)
        : submitNightCall(current, role, action),
    );
    if (succeeded) setEditingRole(null);
  }

  function handleNightResolution() {
    if (transition((current) => resolveNight(current).match)) setEditingRole(null);
  }

  function handleRestartMatch() {
    if (!window.confirm(
      "Reiniciar a partida? O andamento atual será apagado e as funções serão sorteadas novamente.",
    )) return;
    transition((current) => createMatch({
      id: current.id,
      name: current.name,
      players: current.players.map(({ id, name }) => ({ id, name })),
      roleCounts: getRoleCounts(current.players),
      dayDurationMinutes: current.dayDurationMinutes,
    }));
    setEditingRole(null);
    setVoteChoice("");
  }

  async function handleReplay(game: Game, roleCounts: Record<RoleId, number>) {
    setError("");
    try {
      await onReplay(game, roleCounts);
    } catch (replayError: unknown) {
      setError(errorMessage(replayError));
    }
  }

  async function handlePreparedEdit(
    game: Game,
    roleCounts?: Record<RoleId, number>,
    restart = false,
  ) {
    setError("");
    try {
      const updatedMatch = await onEditPrepared(
        game,
        roleCounts ?? getRoleCounts(match.players),
        restart,
        match,
      );
      replaceMatch(updatedMatch);
      setEditingPreparation(false);
    } catch (editError: unknown) {
      setError(errorMessage(editError));
    }
  }

  function handleVote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const voterId = match.voting?.order[match.voting.nextVoterIndex];
    if (!voterId) return;
    const choice: VoteChoice = voteChoice === "annul"
      ? { kind: "annul" }
      : { kind: "player", playerId: voteChoice };
    if (transition((current) => {
      const recorded = recordVote(current, voterId, choice);
      return isVotingDecided(recorded) ? resolveVoting(recorded).match : recorded;
    })) {
      setVoteChoice("");
    }
  }

  const phaseLabels: Record<MatchState["phase"], string> = {
    prepared: "Preparação",
    night: "Noite",
    "seer-result": "Resultado da investigação",
    "mentalist-result": "Resultado da leitura",
    "night-resolution": "Confirmação da noite",
    dawn: "Amanhecer",
    discussion: "Discussão",
    voting: "Votação",
    "ready-for-night": "Pronta para a próxima noite",
    finished: "Partida encerrada",
  };
  const alivePlayers = match.players.filter((player) => player.status === "alive");
  const currentRole = match.night?.schedule[match.night.nextCallIndex];
  const currentVoterId = match.voting?.order[match.voting.nextVoterIndex];
  const liveVoteCounts = match.voting?.votes.reduce<Record<string, number>>((counts, vote) => {
    const key = vote.choice.kind === "annul" ? "annul" : vote.choice.playerId;
    counts[key] = (counts[key] ?? 0) + 1;
    return counts;
  }, {}) ?? {};
  const latestNight = getLatestNight(match);
  const seerResult = getSeerResult(match);
  const silencedPlayerId = getSilencedPlayerId(match);
  const latestVote = [...match.history].reverse().find(
    (entry) => entry.type === "vote-resolved",
  );
  const remainingMs = match.discussion?.status === "running" && match.discussion.startedAtMs !== null
    ? Math.max(0, match.discussion.remainingMs - Math.max(0, now - match.discussion.startedAtMs))
    : match.discussion?.remainingMs ?? 0;
  const timeLabel = `${String(Math.floor(remainingMs / 60_000)).padStart(2, "0")}:${String(
    Math.floor((remainingMs % 60_000) / 1_000),
  ).padStart(2, "0")}`;

  return (
    <section className="master-console" aria-labelledby="console-title">
      <div className="privacy-banner" role="note">
        <strong>TELA PRIVADA DO MESTRE</strong>
        <span>Papéis, ações, votos e resultados abaixo são secretos. Não projete nem mostre esta tela aos participantes.</span>
        <span>Os dados ficam apenas neste navegador e dispositivo; eles podem ser perdidos se os dados locais forem apagados.</span>
        <span>Use apenas uma aba para conduzir esta partida; alterações simultâneas não são conciliadas.</span>
      </div>

      <div className="console-heading">
        <div>
          <p className="eyebrow">{match.name} · NOITE {match.round || 1}</p>
          <h2 id="console-title">{phaseLabels[match.phase]}</h2>
        </div>
        <div className="console-heading-actions">
          <button
            className="danger-button"
            disabled={storageStatus !== "saved"}
            onClick={handleRestartMatch}
            type="button"
          >
            Reiniciar partida
          </button>
          <button className="secondary-button" disabled={storageStatus === "saving"} onClick={() => {
            if (storageStatus !== "error" || window.confirm("As últimas alterações não foram salvas. Sair e perdê-las?")) {
              onExit();
            }
          }} type="button">
            Voltar às partidas
          </button>
        </div>
      </div>

      {error && <p className="message error-message" role="alert">{error}</p>}
      {storageStatus === "error" ? (
        <div className="message error-message" role="alert">
          <p>Não foi possível salvar o progresso: {storageError} As alterações continuam nesta tela, mas serão perdidas ao sair.</p>
          <button className="secondary-button" onClick={() => persist(match)} type="button">Tentar salvar novamente</button>
        </div>
      ) : (
        <p className="field-hint" role="status">{storageStatus === "saving" ? "Salvando progresso..." : "Progresso salvo neste dispositivo."}</p>
      )}

      <fieldset className="console-controls" disabled={storageStatus !== "saved"}>
      {match.phase === "prepared" && (
        <section className="phase-panel">
          {editingPreparation ? (
            <GameEditor
              game={initialGame}
              match={match}
              onCancel={() => setEditingPreparation(false)}
              onSave={handlePreparedEdit}
              submitLabel="Salvar alterações"
            />
          ) : (
            <>
              <h3>Distribuição secreta</h3>
              <p>O sorteio é exibido somente nesta tela do mestre. Entregue as cartas físicas aos participantes.</p>
              <PlayerRoster match={match} />
              <button
                className="secondary-button"
                onClick={() => setEditingPreparation(true)}
                type="button"
              >
                Editar partida
              </button>
              <button
                className="secondary-button"
                onClick={() => transition((current) => {
                  if (current.phase !== "prepared") {
                    throw new Error("O sorteio só pode ser refeito antes de iniciar a partida.");
                  }
                  return createMatch({
                    id: current.id,
                    name: current.name,
                    players: current.players.map(({ id, name }) => ({ id, name })),
                    roleCounts: getRoleCounts(current.players),
                    dayDurationMinutes: current.dayDurationMinutes,
                  });
                })}
                type="button"
              >
                Sortear funções novamente
              </button>
              <button
                className="primary-button"
                onClick={() => transition((current) => startMatch(current))}
                type="button"
              >
                Iniciar a partida
              </button>
            </>
          )}
        </section>
      )}

      {match.phase === "night" && currentRole && !match.night?.awakeningRequired && (
        <section className="phase-panel">
          <p className="step-number">{String(match.night!.nextCallIndex + 1).padStart(2, "0")}</p>
          <h3>Chamar: {ROLE_LABELS[currentRole]}</h3>
          <p>
            {currentRole === "revealer"
              ? "Chame o Denunciador e registre a escolha individual dele."
              : currentRole === "cupid"
                ? "Chame o Cupido para escolher o par. Ele conhece a escolha; não informe os jogadores conectados."
                  : currentRole === "hooker"
                    ? "Chame a Quenga para registrar a escolha individual dela. A ação é opcional."
                    : currentRole === "mentalist"
                      ? "Chame o Mentalista para apontar dois jogadores vivos e comparar seus times."
                      : currentRole === "priest"
                        ? "Chame o Padre para optar por proteger um jogador vivo nesta noite. O poder só pode ser usado uma vez."
                        : "Oriente o grupo a agir em conjunto e registre uma única escolha final."}
          </p>
          <div className="called-role-players">
            <p className="detail-label">JOGADORES DESTA FUNÇÃO</p>
            <ul>
              {match.players
                .filter((player) => player.role === currentRole)
                .map((player) => (
                  <li className={player.status === "alive" ? "" : "inactive"} key={player.id}>
                    <span>{player.name}</span>
                    <span>{player.status === "alive" ? "Vivo" : player.status === "dead" ? "Morto" : "Exilado"}</span>
                  </li>
                ))}
            </ul>
          </div>
          {editingRole ? (
            <NightActionForm
              key={`revise-${editingRole}`}
              initialAction={match.night?.actions.find((record) => record.role === editingRole)?.action}
              match={match}
              onCancel={() => setEditingRole(null)}
              onSubmit={(action) => handleNightAction(editingRole, action, true)}
              role={editingRole}
              submitLabel="Salvar correção"
            />
          ) : match.players.some(
            (player) => player.role === currentRole && player.status === "alive",
          ) ? (
            <NightActionForm
              key={`${match.round}-${currentRole}-${match.night!.nextCallIndex}`}
              match={match}
              onSubmit={(action) => handleNightAction(currentRole, action)}
              role={currentRole}
              submitLabel="Registrar chamada e avançar"
            />
          ) : (
            <>
              <p className="message">Nenhum participante vivo nesta função. Mantenha a chamada sem registrar ação.</p>
              <button
                className="primary-button"
                onClick={() => handleNightAction(currentRole)}
                type="button"
              >
                Avançar sem ação
              </button>
            </>
          )}
        </section>
      )}

      {match.phase === "night" && match.night?.awakeningRequired && (
        <section className="phase-panel">
          <h3>Despertar discreto</h3>
          <p>
            Antes de chamar os Lobisomens, acorde discretamente{" "}
            <strong>
              {match.players.find((player) =>
                player.status === "alive" && player.pendingCursedConversion,
              )?.name ?? "o Amaldiçoado"}
            </strong>
            . Ele só passa a ser Lobisomem e saberá da conversão a partir deste momento.
          </p>
          <p>Não revele a conversão ao grupo. Depois de acordá-lo em particular, confirme para iniciar a chamada dos Lobisomens.</p>
          <button
            className="primary-button"
            onClick={() => transition((current) => awakenCursed(current))}
            type="button"
          >
            Acordei discretamente o Amaldiçoado
          </button>
        </section>
      )}

      {match.phase === "seer-result" && match.night && (
        <section className="phase-panel">
          <h3>Resultado da investigação</h3>
          {seerResult ? (
            <p>
              <strong>{playerName(match, seerResult.targetId)}</strong>{" "}
              {seerResult.isWerewolf ? "é Lobisomem." : "não é Lobisomem."}
            </p>
          ) : (
            <p className="message error-message">Não foi possível localizar a pessoa investigada.</p>
          )}
          <p>Informe o resultado à Vidente e peça que durma novamente.</p>
          <button
            className="primary-button"
            onClick={() => transition((current) => continueAfterSeerResult(current))}
            type="button"
          >
            Vidente pode dormir novamente
          </button>
        </section>
      )}

      {match.phase === "mentalist-result" && match.night && (
        <section className="phase-panel">
          <h3>Resultado da leitura</h3>
          {match.night.actions
            .filter((record) => record.role === "mentalist" && record.action.kind === "mentalist-compare")
            .map(({ action }) => {
              if (action.kind !== "mentalist-compare") return null;
              const firstTarget = match.players.find((player) => player.id === action.firstTargetId);
              const secondTarget = match.players.find((player) => player.id === action.secondTargetId);
              if (!firstTarget || !secondTarget) {
                return <p className="message error-message" key={action.firstTargetId}>Não foi possível localizar os jogadores comparados.</p>;
              }
              const sameTeam = (firstTarget.role === "werewolf") === (secondTarget.role === "werewolf");
              return (
                <p key={`${action.firstTargetId}-${action.secondTargetId}`}>
                  <strong>{firstTarget.name}</strong> e <strong>{secondTarget.name}</strong>{" "}
                  {sameTeam ? "fazem parte do mesmo time." : "não fazem parte do mesmo time."}
                </p>
              );
            })}
          <p>Informe o resultado ao Mentalista e peça que durma novamente.</p>
          <button
            className="primary-button"
            onClick={() => transition((current) => continueAfterMentalistResult(current))}
            type="button"
          >
            Confirmar resultado e continuar
          </button>
        </section>
      )}

      {match.phase === "night-resolution" && match.night && (
        <section className="phase-panel">
          <h3>Revisar ações antes de confirmar</h3>
          <p>Esta revisão é a última oportunidade de corrigir as ações da noite.</p>
          {match.night.actions.map(({ role, action }) =>
            role === "spellcaster" && action.kind === "spellcaster-silence" ? (
              <p className="message" key="spellcaster-reminder">
                <strong>Lembrete:</strong> aproxime-se sem fazer barulho e toque no ombro de{" "}
                {playerName(match, action.targetId)} para sinalizar o silenciamento. Mantenha a escolha privada.
              </p>
            ) : null,
          )}
          {match.night.actions.length === 0 ? (
            <p className="empty-state compact">Nenhuma ação foi registrada.</p>
          ) : (
            <ul className="private-list">
              {match.night.actions.map(({ role, action }) => (
                <li key={role}>
                  <span><strong>{ROLE_LABELS[role]}</strong><span>{formatNightAction(match, action)}</span></span>
                  {role !== "seer" && (
                    <button className="text-button" onClick={() => setEditingRole(role)} type="button">Editar</button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {editingRole && (
            <NightActionForm
              key={`review-${editingRole}`}
              initialAction={match.night.actions.find((record) => record.role === editingRole)?.action}
              match={match}
              onCancel={() => setEditingRole(null)}
              onSubmit={(action) => handleNightAction(editingRole, action, true)}
              role={editingRole}
              submitLabel="Salvar correção"
            />
          )}
          <button className="primary-button" onClick={handleNightResolution} type="button">
            Confirmar resolução da noite
          </button>
        </section>
      )}

      {match.phase === "dawn" && latestNight && (
        <section className="phase-panel">
          <h3>Resultado privado da noite</h3>
          <p className="public-script">
            <strong>Para anunciar:</strong>{" "}
            {latestNight.eliminatedPlayerIds.length
              ? `foram eliminados: ${latestNight.eliminatedPlayerIds.map((id) => playerName(match, id)).join(", ")}.`
              : "ninguém foi eliminado durante a noite."}
          </p>
          <p className="field-label">Investigações da Vidente (privado)</p>
          {latestNight.investigations.length ? (
            <ul className="private-list">
              {latestNight.investigations.map((result) => (
                <li key={result.targetId}>
                  <span><strong>{playerName(match, result.targetId)}</strong><span>{result.isWerewolf ? "É Lobisomem" : "Não é Lobisomem"}</span></span>
                </li>
              ))}
            </ul>
          ) : <p className="field-hint">Nenhuma investigação registrada.</p>}
          {(latestNight.pendingCursedConversionPlayerIds?.length ?? 0) > 0 && (
            <p className="message">
              Informação privada do mestre: a conversão de{" "}
              {(latestNight.pendingCursedConversionPlayerIds ?? []).map((id) => playerName(match, id)).join(", ")}{" "}
              está pendente. Mantenha em segredo até despertá-lo discretamente na próxima noite.
            </p>
          )}
          {silencedPlayerId && (
            <p className="message">
              <strong>Silenciamento (privado):</strong> {playerName(match, silencedPlayerId)} não pode falar
              até o fim da votação. Aproxime-se sem fazer barulho e toque no ombro da pessoa; não revele o alvo.
            </p>
          )}
          <PlayerRoster match={match} />
          <button
            className="primary-button"
            onClick={() => transition((current) => startDiscussion(current, Date.now()))}
            type="button"
          >
            Abrir discussão e iniciar temporizador
          </button>
        </section>
      )}

      {match.phase === "discussion" && match.discussion && (
        <section className="phase-panel timer-panel">
          <h3>Discussão</h3>
          {silencedPlayerId && match.players.some(
            (player) => player.id === silencedPlayerId && player.status === "alive",
          ) && (
            <p className="message">
              <strong>Silenciado (privado):</strong> {playerName(match, silencedPlayerId)} não pode falar
              até o fim da votação. Aproxime-se sem fazer barulho e toque no ombro da pessoa; mantenha o alvo em segredo.
            </p>
          )}
          <p className="timer-display" role="timer" aria-live="off">{timeLabel}</p>
          <p>
            {match.discussion.status === "expired"
              ? "Tempo esgotado. A votação só começa quando o mestre decidir."
              : match.discussion.status === "paused"
                ? "Temporizador pausado."
                : match.discussion.status === "ended"
                  ? "Discussão encerrada."
                  : "Temporizador em andamento."}
          </p>
          <div className="button-row">
            {match.discussion.status === "running" && (
              <>
                <button className="secondary-button" onClick={() => transition((current) => pauseDiscussion(current, Date.now()))} type="button">Pausar</button>
                <button className="secondary-button" onClick={() => transition((current) => endDiscussion(current, Date.now()))} type="button">Encerrar discussão</button>
              </>
            )}
            {match.discussion.status === "paused" && (
              <>
                <button className="secondary-button" onClick={() => transition((current) => resumeDiscussion(current, Date.now()))} type="button">Retomar</button>
                <button className="secondary-button" onClick={() => transition((current) => endDiscussion(current, Date.now()))} type="button">Encerrar discussão</button>
              </>
            )}
            {(match.discussion.status === "ended" || match.discussion.status === "expired") && (
              <>
                <button className="primary-button" onClick={() => transition((current) => startVoting(current))} type="button">
                  Iniciar votação
                </button>
                <button className="secondary-button" onClick={() => transition((current) => skipVoting(current))} type="button">
                  Pular votação e iniciar noite
                </button>
              </>
            )}
          </div>
        </section>
      )}

      {match.phase === "voting" && match.voting && (
        <section className="phase-panel">
          <h3>{currentVoterId
            ? `Voto ${match.voting.nextVoterIndex + 1} de ${match.voting.order.length}`
            : "Todos os votos foram registrados"}</h3>
          {silencedPlayerId && match.players.some(
            (player) => player.id === silencedPlayerId && player.status === "alive",
          ) && (
            <p className="message">
              <strong>Silenciado (privado):</strong> {playerName(match, silencedPlayerId)} não pode falar,
              mas continua votando. Registre a escolha sem fala e mantenha o alvo em segredo.
            </p>
          )}
          {currentVoterId ? (
            <>
              <p>Registre em privado o voto aberto de <strong>{playerName(match, currentVoterId)}</strong>.</p>
              <form className="action-form" onSubmit={handleVote}>
                <fieldset className="player-picker">
                  <legend>Voto · votos registrados até agora</legend>
                  <div className="player-choice-grid">
                    {alivePlayers.map((player) => {
                      const canVoteFor = player.id !== currentVoterId;
                      return (
                        <label
                          className={`player-choice${canVoteFor ? "" : " unavailable"}${voteChoice === player.id ? " selected" : ""}`}
                          key={player.id}
                          title={canVoteFor ? player.name : "Não pode votar em si mesmo"}
                        >
                          <input
                            checked={voteChoice === player.id}
                            disabled={!canVoteFor}
                            name="vote-choice"
                            onChange={() => setVoteChoice(player.id)}
                            required={canVoteFor}
                            type="radio"
                            value={player.id}
                          />
                          <span className="player-choice-name">{player.name}</span>
                          <span className="player-choice-status">
                            {canVoteFor ? "Votos" : "Não pode votar em si"} · {liveVoteCounts[player.id] ?? 0}
                          </span>
                        </label>
                      );
                    })}
                    <label className={`player-choice${voteChoice === "annul" ? " selected" : ""}`}>
                      <input
                        checked={voteChoice === "annul"}
                        name="vote-choice"
                        onChange={() => setVoteChoice("annul")}
                        required
                        type="radio"
                        value="annul"
                      />
                      <span className="player-choice-name">Anular</span>
                      <span className="player-choice-status">Votos · {liveVoteCounts.annul ?? 0}</span>
                    </label>
                  </div>
                </fieldset>
                <button className="primary-button" disabled={!voteChoice} type="submit">Registrar voto</button>
              </form>
            </>
          ) : (
            <p>Confira a quantidade de votos registrados e confirme a apuração.</p>
          )}
          <p className="field-hint">{match.voting.votes.length} voto(s) registrado(s); ordem e escolhas são privadas do mestre.</p>
        </section>
      )}

      {match.phase === "ready-for-night" && (
        <section className="phase-panel">
          <h3>Resultado da votação</h3>
          <VoteOutcome match={match} />
          <p className="public-script">
            <strong>Para anunciar:</strong>{" "}
            {formatVoteAnnouncement(
              match,
              latestVote?.type === "vote-resolved" ? latestVote : undefined,
            )}
          </p>
          <PlayerRoster match={match} />
          <button className="primary-button" onClick={() => transition((current) => startNextNight(current))} type="button">
            Iniciar noite {match.round + 1}
          </button>
        </section>
      )}

      {match.phase === "finished" && (
        <section className="phase-panel">
          <h3>Partida encerrada</h3>
          <p className="public-script">
            <strong>Para anunciar:</strong> vitória dos {match.winner === "werewolves" ? "Lobisomens" : "Aldeões"}.
          </p>
          {match.history.at(-1)?.type === "vote-resolved" && latestVote?.outcome === "exiled" && (
            <p className="public-script">
              <strong>Resultado da última votação:</strong>{" "}
              {formatVoteAnnouncement(match, latestVote)}
            </p>
          )}
          {latestNight && <p>Eliminados nesta noite: {latestNight.eliminatedPlayerIds.map((id) => playerName(match, id)).join(", ") || "ninguém"}.</p>}
          <PlayerRoster match={match} />
          {editingReplay ? (
            <GameEditor
              game={initialGame}
              match={match}
              onCancel={() => setEditingReplay(false)}
              onSave={(game, roleCounts) => handleReplay(game, roleCounts ?? getRoleCounts(match.players))}
              restartOnSave
              submitLabel="Salvar e sortear novamente"
            />
          ) : (
            <div className="button-row">
              <button
                className="primary-button"
                onClick={() => handleReplay(initialGame, getRoleCounts(match.players))}
                type="button"
              >
                Jogar novamente
              </button>
              <button className="secondary-button" onClick={() => setEditingReplay(true)} type="button">
                Jogar novamente e editar participantes
              </button>
            </div>
          )}
        </section>
      )}

      <section className="phase-panel history-panel">
        <h3>Histórico privado</h3>
        {match.history.length === 0 ? (
          <p className="field-hint">Os resultados confirmados aparecerão aqui.</p>
        ) : (
          <ol className="history-list">
            {match.history.map((entry, index) => (
              <li key={`${entry.type}-${entry.round}-${index}`}>
                <strong>{entry.type === "night-resolved" ? `Noite ${entry.round}` : `Votação ${entry.round}`}</strong>
                {entry.type === "night-resolved" ? (
                  <>
                    <span>Ações: {entry.actions.map(({ role, action }) => `${ROLE_LABELS[role]} — ${formatNightAction(match, action)}`).join("; ") || "nenhuma"}.</span>
                    <span>Eliminados: {entry.eliminatedPlayerIds.map((id) => playerName(match, id)).join(", ") || "ninguém"}.</span>
                    {(entry.pendingCursedConversionPlayerIds?.length ?? 0) > 0 && (
                      <span>Conversão pendente, manter em segredo: {(entry.pendingCursedConversionPlayerIds ?? []).map((id) => playerName(match, id)).join(", ")}.</span>
                    )}
                    {(entry.convertedPlayerIds?.length ?? 0) > 0 && (
                      <span>Conversão efetiva nesta noite: {(entry.convertedPlayerIds ?? []).map((id) => playerName(match, id)).join(", ")}.</span>
                    )}
                  </>
                ) : (
                  <>
                    <span>Resultado: {entry.outcome === "exiled" ? `exílio de ${playerName(match, entry.exiledPlayerId!)}` : "anulada"}.</span>
                    {(entry.linkedEliminatedPlayerIds?.length ?? 0) > 0 && (
                      <span>Eliminado pelo vínculo: {entry.linkedEliminatedPlayerIds?.map((id) => playerName(match, id)).join(", ")}.</span>
                    )}
                    <span>Votos para anular: {entry.annulVotes}.</span>
                  </>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>
      </fieldset>
    </section>
  );
}

function App({ initialGameId }: { initialGameId?: string } = {}) {
  const [games, setGames] = useState<Game[]>([]);
  const [selectedGame, setSelectedGame] = useState<Game | null>(null);
  const [editingGameId, setEditingGameId] = useState<string | null>(null);
  const [activeMatch, setActiveMatch] = useState<MatchState | null>(null);
  const [selectedMatch, setSelectedMatch] = useState<MatchState | null>(null);
  const [loadingMatch, setLoadingMatch] = useState(false);
  const [matchLoadError, setMatchLoadError] = useState("");
  const [matchLoadAttempt, setMatchLoadAttempt] = useState(0);
  const [gameName, setGameName] = useState("");
  const [playerNames, setPlayerNames] = useState(["", "", "", "", ""]);
  const [roleCounts, setRoleCounts] = useState<Record<RoleId, number>>(INITIAL_ROLE_COUNTS);
  const [dayDurationMinutes, setDayDurationMinutes] = useState(5);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupError, setBackupError] = useState("");
  const [backupNotice, setBackupNotice] = useState("");

  useEffect(() => {
    let active = true;
    if (initialGameId) {
      setSelectedGame(null);
      setSelectedMatch(null);
      setError("");
    }

    listGames()
      .then((savedGames) => {
        if (!active) return;
        setGames(savedGames);
        setError("");
        if (initialGameId) {
          const initialGame = savedGames.find((game) => game.id === initialGameId);
          if (initialGame) {
            setSelectedGame(initialGame);
          } else {
            setError("O cadastro solicitado não foi encontrado neste dispositivo.");
          }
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
  }, [initialGameId]);

  useEffect(() => {
    let active = true;
    setSelectedMatch(null);
    setMatchLoadError("");
    if (!selectedGame || activeMatch) {
      setLoadingMatch(false);
      return () => { active = false; };
    }
    setLoadingMatch(true);
    getMatch(selectedGame.id)
      .then((savedMatch) => {
        if (active) setSelectedMatch(savedMatch ?? null);
      })
      .catch((loadError: unknown) => {
        if (active) setMatchLoadError(errorMessage(loadError));
      })
      .finally(() => {
        if (active) setLoadingMatch(false);
      });
    return () => { active = false; };
  }, [selectedGame, activeMatch, matchLoadAttempt]);

  async function handleCreateGame(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");

    try {
      const players: PlayerInput[] = playerNames
        .filter((playerName) => playerName.trim())
        .map((playerName) => ({ id: crypto.randomUUID(), name: playerName }));
      const game = createGame({
        id: crypto.randomUUID(),
        name: gameName,
        players,
        createdAt: new Date().toISOString(),
      });
      const match = makeMatch(game, roleCounts, dayDurationMinutes);

      setSaving(true);
      await saveGameAndMatch(game, match);
      setGames((currentGames) => [game, ...currentGames]);
      setSelectedGame(game);
      setActiveMatch(match);
      setGameName("");
      setPlayerNames(["", "", "", "", ""]);
      setRoleCounts(INITIAL_ROLE_COUNTS);
      setDayDurationMinutes(5);
      setNotice("");
    } catch (saveError: unknown) {
      setError(errorMessage(saveError));
    } finally {
      setSaving(false);
    }
  }

  function updatePlayerName(index: number, name: string) {
    setPlayerNames((currentNames) =>
      currentNames.map((currentName, currentIndex) =>
        currentIndex === index ? name : currentName,
      ),
    );
  }

  function addPlayerField() {
    setPlayerNames((currentNames) => currentNames.length < 75 ? [...currentNames, ""] : currentNames);
  }

  function removePlayerField(index: number) {
    setPlayerNames((currentNames) =>
      currentNames.filter((_, currentIndex) => currentIndex !== index),
    );
  }

  async function prepareSelectedGame() {
    if (!selectedGame) return;
    setError("");
    setNotice("");
    try {
      const match = makeMatch(selectedGame, roleCounts, dayDurationMinutes);
      setSaving(true);
      await saveMatch(match);
      setSelectedMatch(match);
      setActiveMatch(match);
    } catch (prepareError: unknown) {
      setError(errorMessage(prepareError));
    } finally {
      setSaving(false);
    }
  }

  async function saveEditedGame(
    updatedGame: Game,
    roleCounts?: Record<RoleId, number>,
    restart = false,
  ) {
    const savedMatch = selectedMatch?.id === updatedGame.id ? selectedMatch : undefined;
    let updatedMatch: MatchState | undefined;
    if (savedMatch && restart) {
      if (!roleCounts) throw new Error("A composição das cartas não foi informada.");
      updatedMatch = makeMatch(updatedGame, roleCounts, savedMatch.dayDurationMinutes);
      await saveGameAndMatch(updatedGame, updatedMatch);
    } else if (savedMatch) {
      const editedPlayers = new Map(updatedGame.players.map((player) => [player.id, player]));
      if (savedMatch.players.length !== updatedGame.players.length ||
          savedMatch.players.some((player) => !editedPlayers.has(player.id))) {
        throw new Error("A lista de participantes mudou sem reiniciar o progresso.");
      }
      updatedMatch = {
        ...savedMatch,
        name: updatedGame.name,
        players: savedMatch.players.map((player) => {
          const editedPlayer = editedPlayers.get(player.id);
          if (!editedPlayer) {
            throw new Error("Um participante da partida não está presente no cadastro atualizado.");
          }
          return { ...player, name: editedPlayer.name };
        }),
      };
      await saveGameAndMatch(updatedGame, updatedMatch);
    } else {
      await saveGame(updatedGame);
    }

    setGames((currentGames) =>
      currentGames
        .map((game) => game.id === updatedGame.id ? updatedGame : game)
        .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt)),
    );
    setSelectedGame(updatedGame);
    setSelectedMatch(updatedMatch ?? null);
    setEditingGameId(null);
  }

  async function saveReplay(game: Game, roleCounts: Record<RoleId, number>) {
    const duration = activeMatch?.dayDurationMinutes ?? 5;
    const match = makeMatch(game, roleCounts, duration);
    await saveGameAndMatch(game, match);
    setGames((currentGames) =>
      [
        game,
        ...currentGames.filter((savedGame) => savedGame.id !== game.id),
      ].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt)),
    );
    setSelectedGame(game);
    setSelectedMatch(match);
    setEditingGameId(null);
    setActiveMatch(match);
  }

  async function savePreparedEdit(
    game: Game,
    roleCounts: Record<RoleId, number>,
    restart: boolean,
    currentMatch: MatchState,
  ): Promise<MatchState> {
    const updatedMatch = restart
      ? makeMatch(game, roleCounts, currentMatch.dayDurationMinutes)
      : {
          ...currentMatch,
          name: game.name,
          players: currentMatch.players.map((player) => {
            const editedPlayer = game.players.find(({ id }) => id === player.id);
            if (!editedPlayer) {
              throw new Error("Um participante da partida não está presente no cadastro atualizado.");
            }
            return { ...player, name: editedPlayer.name };
          }),
        };
    await saveGameAndMatch(game, updatedMatch);
    setGames((currentGames) =>
      currentGames
        .map((savedGame) => savedGame.id === game.id ? game : savedGame)
        .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt)),
    );
    setSelectedGame(game);
    setSelectedMatch(updatedMatch);
    return updatedMatch;
  }

  async function removeSelectedGame() {
    if (!selectedGame) return;
    if (!window.confirm(`Excluir a partida "${selectedGame.name}" e seu cadastro deste dispositivo?`)) {
      return;
    }

    setError("");
    setSaving(true);
    try {
      await deleteGame(selectedGame.id);
      setGames((currentGames) => currentGames.filter((game) => game.id !== selectedGame.id));
      setSelectedGame(null);
      setEditingGameId(null);
    } catch (deleteError: unknown) {
      setError(errorMessage(deleteError));
    } finally {
      setSaving(false);
    }
  }

  async function handleExportBackup() {
    setBackupError("");
    setBackupNotice("");
    setBackupBusy(true);
    try {
      const backup = await createBackup();
      const file = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = `werewolf-god-backup-${new Date().toISOString().slice(0, 10)}.json`;
      try {
        link.click();
      } finally {
        URL.revokeObjectURL(url);
      }
      setBackupNotice(`Backup de ${backup.games.length} partida(s) exportado. Guarde o arquivo em local seguro.`);
    } catch (exportError: unknown) {
      setBackupError(errorMessage(exportError));
    } finally {
      setBackupBusy(false);
    }
  }

  async function handleImportBackup(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;

    setBackupError("");
    setBackupNotice("");
    setBackupBusy(true);
    try {
      let contents: unknown;
      const text = await file.text();
      try {
        contents = JSON.parse(text);
      } catch {
        throw new Error("O arquivo selecionado não contém JSON válido.");
      }
      const backup = parseBackup(contents);
      if (!window.confirm(
        `Importar ${backup.games.length} partida(s)? Partidas com o mesmo identificador serão substituídas; as demais partidas locais serão mantidas.`,
      )) {
        return;
      }

      const importedCount = await importBackup(backup);
      const updatedGames = await listGames();
      setGames(updatedGames);
      setSelectedGame(null);
      setSelectedMatch(null);
      setEditingGameId(null);
      setBackupNotice(`${importedCount} partida(s) importada(s). Os cadastros correspondentes foram atualizados.`);
    } catch (importError: unknown) {
      setBackupError(errorMessage(importError));
    } finally {
      setBackupBusy(false);
    }
  }

  if (activeMatch) {
    const initialGame = selectedGame?.id === activeMatch.id
      ? selectedGame
      : games.find((game) => game.id === activeMatch.id) ?? {
          id: activeMatch.id,
          name: activeMatch.name,
          players: activeMatch.players.map(({ id, name }) => ({ id, name })),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
    return (
      <div className="app-shell">
        <header className="topbar">
          <a
            className="brand"
            href="/"
            aria-label="Werewolf Moderator, início"
            onClick={(event) => {
              event.preventDefault();
              setActiveMatch(null);
            }}
          >
            <span className="brand-mark" aria-hidden="true">W</span>
            <span className="brand-copy">
              <strong>WEREWOLF MODERATOR</strong>
              <span>ASSISTENTE DO MESTRE</span>
              <span className="release-version">{RELEASE_LABEL}</span>
            </span>
          </a>
          <span className="status-pill"><span /> TELA PRIVADA</span>
        </header>
        <main>
          <MasterConsole
            key={`${activeMatch.id}-${activeMatch.phase}-${activeMatch.history.length}`}
            initialGame={initialGame}
            initialMatch={activeMatch}
            onEditPrepared={savePreparedEdit}
            onExit={() => setActiveMatch(null)}
            onReplay={saveReplay}
          />
        </main>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Werewolf Moderator, início">
          <span className="brand-mark" aria-hidden="true">W</span>
          <span className="brand-copy">
            <strong>WEREWOLF MODERATOR</strong>
            <span>ASSISTENTE DO MESTRE</span>
            <span className="release-version">{RELEASE_LABEL}</span>
          </span>
        </a>
        <div className="topbar-actions">
          <a className="catalog-link" href="#personagens">Personagens</a>
          <span className="status-pill"><span /> VERSÃO ATUAL</span>
        </div>
      </header>

      <main>
        <section className="intro" aria-labelledby="page-title">
          <p className="eyebrow">A NOITE COMEÇA COM UMA BOA PREPARAÇÃO</p>
          <h1 id="page-title">Sua mesa,<br /><em>sob seu comando.</em></h1>
          <p className="intro-copy">
            Prepare a composição, sorteie os papéis e conduza cada fase. As informações
            secretas são apresentadas somente na tela privada do mestre.
          </p>
        </section>

        <div className="workspace">
          <section className="panel create-panel" aria-labelledby="create-title">
            <div className="panel-heading">
              <span className="step-number">01</span>
              <div>
                <p className="eyebrow">PREPARAÇÃO</p>
                <h2 id="create-title">Nova partida</h2>
              </div>
            </div>

            <form onSubmit={handleCreateGame}>
              <label className="field-label" htmlFor="game-name">Nome da partida</label>
              <input
                autoComplete="off"
                id="game-name"
                maxLength={60}
                onChange={(event) => setGameName(event.target.value)}
                placeholder="Ex.: Noite na Vila"
                required
                value={gameName}
              />

              <div className="players-heading">
                <span className="field-label">Participantes ({playerNames.filter((name) => name.trim()).length})</span>
                <span className="field-hint">De 5 a 75 jogadores</span>
              </div>

              <div className="player-fields">
                {playerNames.map((playerName, index) => (
                  <div className="player-field" key={index}>
                    <span className="player-index" aria-hidden="true">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <input
                      aria-label={`Nome do participante ${index + 1}`}
                      autoComplete="off"
                      maxLength={40}
                      onChange={(event) => updatePlayerName(index, event.target.value)}
                      placeholder={`Participante ${index + 1}`}
                      value={playerName}
                    />
                    {playerNames.length > 1 && (
                      <button
                        aria-label={`Remover participante ${index + 1}`}
                        className="remove-player"
                        onClick={() => removePlayerField(index)}
                        type="button"
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <button className="add-player" disabled={playerNames.length >= 75} onClick={addPlayerField} type="button">
                <span aria-hidden="true">+</span> Adicionar participante
              </button>

              <div className="setup-options">
                <p className="detail-label">CARTAS POR FUNÇÃO</p>
                <p className="field-hint">A soma deve corresponder aos participantes nomeados.</p>
                <RoleCountGroups
                  onChange={(role, value) =>
                    setRoleCounts((counts) => ({ ...counts, [role]: value }))
                  }
                  roleCounts={roleCounts}
                />
                <label className="field-label duration-field" htmlFor="day-duration">
                  Duração da discussão (minutos)
                  <select
                    id="day-duration"
                    onChange={(event) => setDayDurationMinutes(Number(event.target.value))}
                    value={dayDurationMinutes}
                  >
                    {Array.from({ length: 10 }, (_, index) => index + 1).map((minutes) => (
                      <option key={minutes} value={minutes}>{minutes} minuto(s)</option>
                    ))}
                  </select>
                </label>
              </div>

              {error && <p className="message error-message" role="alert">{error}</p>}
              {notice && <p className="message success-message" role="status">{notice}</p>}

              <button className="primary-button" disabled={saving || loading} type="submit">
                {saving ? "Salvando..." : "Sortear papéis e preparar"}
                <span aria-hidden="true">↗</span>
              </button>
              <p className="local-note">
                <span aria-hidden="true">◈</span> Cadastro salvo neste dispositivo
              </p>
            </form>
          </section>

          <section className="panel games-panel" aria-labelledby="games-title">
            <div className="panel-heading">
              <span className="step-number">02</span>
              <div>
                <p className="eyebrow">CONTINUE DE ONDE PAROU</p>
                <h2 id="games-title">Suas partidas</h2>
              </div>
            </div>

            {loading ? (
              <p className="empty-state">Carregando partidas salvas...</p>
            ) : games.length === 0 ? (
              <div className="empty-state">
                <span className="empty-icon" aria-hidden="true">☾</span>
                <p>Nenhuma partida por aqui.</p>
                <span>Crie uma nova para começar a preparar sua mesa.</span>
              </div>
            ) : (
              <ul className="game-list">
                {games.map((game) => (
                  <li key={game.id}>
                    <button
                      aria-pressed={selectedGame?.id === game.id}
                      className={`game-card${selectedGame?.id === game.id ? " selected" : ""}`}
                      onClick={() => setSelectedGame(game)}
                      type="button"
                    >
                      <span className="game-card-icon" aria-hidden="true">☾</span>
                      <span className="game-card-copy">
                        <strong>{game.name}</strong>
                        <span>{game.players.length} participantes</span>
                      </span>
                      <span className="game-card-arrow" aria-hidden="true">›</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {selectedGame && (
              <div className="game-detail">
                {editingGameId === selectedGame.id ? (
                  <GameEditor
                    game={selectedGame}
                    onCancel={() => setEditingGameId(null)}
                    onSave={saveEditedGame}
                    match={selectedMatch ?? undefined}
                  />
                ) : (
                  <>
                    <p className="detail-label">PARTICIPANTES</p>
                    <ul>
                      {selectedGame.players.map((player) => (
                        <li key={player.id}>{player.name}</li>
                      ))}
                    </ul>
                    {error && <p className="message error-message" role="alert">{error}</p>}
                    {matchLoadError && <p className="message error-message" role="alert">Não foi possível carregar o progresso: {matchLoadError}</p>}
                    {matchLoadError && <button className="secondary-button" onClick={() => setMatchLoadAttempt((attempt) => attempt + 1)} type="button">Tentar carregar novamente</button>}
                    {loadingMatch && <p className="field-hint" role="status">Carregando progresso...</p>}
                    <div className="game-management-actions">
                      {selectedMatch ? (
                        <button className="primary-button" disabled={saving || loadingMatch} onClick={() => setActiveMatch(selectedMatch)} type="button">
                          Retomar partida
                        </button>
                      ) : (
                        <button className="primary-button" disabled={saving || loadingMatch || !!matchLoadError} onClick={prepareSelectedGame} type="button">
                          Sortear papéis e preparar esta partida
                        </button>
                      )}
                      <button className="secondary-button" disabled={saving || loadingMatch || !!matchLoadError} onClick={() => setEditingGameId(selectedGame.id)} type="button">
                        Editar cadastro
                      </button>
                      <button className="danger-button" disabled={saving} onClick={removeSelectedGame} type="button">
                        {saving ? "Aguarde..." : "Excluir partida"}
                      </button>
                    </div>
                    <p className="detail-note">
                      {selectedMatch
                        ? "Editar somente nomes preserva o progresso. Incluir ou remover participantes substitui o progresso por uma nova partida e sorteio."
                        : "A configuração de cartas e duração acima será usada. O sorteio e a condução ficam nesta tela privada do mestre."}
                    </p>
                  </>
                )}
              </div>
            )}

            <section className="backup-controls" aria-labelledby="backup-title">
              <h3 id="backup-title">Backup e uso offline</h3>
              <p>
                O backup inclui cadastros, papéis, ações e histórico secretos. Mantenha o arquivo privado.
                Depois da primeira visita online, o aplicativo pode ser aberto sem conexão.
              </p>
              <div className="button-row">
                <button
                  className="secondary-button"
                  disabled={backupBusy || loading}
                  onClick={handleExportBackup}
                  type="button"
                >
                  {backupBusy ? "Aguarde..." : "Exportar backup"}
                </button>
                <label className={`secondary-button backup-import${backupBusy || loading ? " disabled" : ""}`}>
                  Importar backup
                  <input
                    accept="application/json,.json"
                    aria-label="Importar backup"
                    disabled={backupBusy || loading}
                    onChange={handleImportBackup}
                    type="file"
                  />
                </label>
              </div>
              {backupError && <p className="message error-message" role="alert">{backupError}</p>}
              {backupNotice && <p className="message success-message" role="status">{backupNotice}</p>}
            </section>
          </section>
        </div>

        <section className="catalog-section" id="personagens" aria-labelledby="catalog-title">
          <div className="catalog-heading">
            <p className="eyebrow">GUIA RÁPIDO</p>
            <h2 id="catalog-title">Personagens da vila</h2>
            <p>
              Veja em poucas palavras o papel de cada personagem. As ilustrações
              são originais e não alteram as regras aprovadas do jogo.
            </p>
          </div>
          <div className="role-catalog">
            {ROLE_IDS.map((role) => (
              <article className={`role-card role-card-${role}`} key={role}>
                <div className="role-card-art">
                  <RoleIllustration role={role} />
                </div>
                <div className="role-card-copy">
                  <p className="role-card-faction">{ROLE_FACTIONS[role]}</p>
                  <h3>{ROLE_LABELS[role]}</h3>
                  <p className="role-card-summary">{ROLE_SUMMARIES[role]}</p>
                  {ROLE_MORE_INFO[role] && (
                    <details
                      aria-label={`Mais informações sobre ${ROLE_LABELS[role]}`}
                      className="role-card-details"
                    >
                      <summary>Ler mais</summary>
                      <ul>
                        {ROLE_MORE_INFO[role]?.map((detail) => <li key={detail}>{detail}</li>)}
                      </ul>
                    </details>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>

        <footer className="page-footer">
          <span>FEITO PARA QUEM CONDUZ A HISTÓRIA</span>
          <span>AS REGRAS SÃO SUAS</span>
        </footer>
      </main>
    </div>
  );
}

export default App;
