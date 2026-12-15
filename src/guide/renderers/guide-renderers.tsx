import { LockKeyhole } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { describeNightCall, type NightCallDraft, type NightCallSlot, type NightCallSlotId } from "../../domain/night-calls";
import { NIGHT_ROLE_ORDER, ROLE_LABELS, type NightRole } from "../../domain/ruleset-v1";
import type { MatchState, NightAction, NightActionRecord, VoteChoice, VoteHistoryEntry } from "../../domain/match";
import { ChoiceGrid, type ChoiceOption } from "../../ui/choice-grid";
import { AckStrip, ScriptCard, SecretCard } from "../../ui/feedback-components";
import { Button, Chip } from "../../ui/primitives";
import { TimerRing } from "../../ui/progress-components";
import { downloadBackup } from "../../infrastructure/backup-download";
import type { VoteTally } from "../../domain/match-selectors";
import type { Slide, SlideNote } from "../slide";
import { CHARACTER_GUIDES } from "../character-guides";
import type { SlideRenderContext } from "../GuidePlayer";

function playerName(match: MatchState, playerId: string): string {
  return match.players.find((player) => player.id === playerId)?.name ?? playerId;
}

function winningTeamLabel(winner: MatchState["winner"]): string {
  return winner === "werewolves" ? "Lobisomens" : winner === "villagers" ? "Aldeões" : "não informado";
}

function scriptLines(slide: Slide) {
  return slide.script?.map((line, index) => <p key={`${index}:${line}`}>{line}</p>);
}

function PrivateNotes({
  match,
  notes,
  script,
  title,
}: {
  match: MatchState;
  notes: SlideNote[];
  script?: string[];
  title: string;
}) {
  return (
    <SecretCard title={title}>
      <p className="guide-renderer__private-label">
        <LockKeyhole aria-hidden="true" size={18} />
        <span>Só você vê — não anuncie à vila.</span>
      </p>
      {script?.map((line, index) => <p key={`${index}:${line}`}>{line}</p>)}
      <ul aria-label="Informações privadas" className="guide-renderer__private-list">
        {notes.map((note, index) => (
          <li key={`${note.kind}:${"playerId" in note ? note.playerId : index}`}>
            {describePrivateNote(match, note)}
          </li>
        ))}
      </ul>
    </SecretCard>
  );
}

function describePrivateNote(match: MatchState, note: SlideNote): string {
  if (!("playerId" in note)) return "";
  const name = playerName(match, note.playerId);
  switch (note.kind) {
    case "spellcaster-touch":
      return `Toque discretamente no ombro de ${name}.`;
    case "silenced":
      return `${name} está silenciado durante a discussão.`;
    case "pending-conversion":
      return `${name} tem uma conversão pendente.`;
    case "blocked-attack":
      return `O ataque contra ${name} foi bloqueado.`;
  }
}

function NarrationRenderer({ match, slide }: SlideRenderContext) {
  if (slide.phase === "vote" && slide.vote?.index === undefined) {
    return <VotingIntroRenderer match={match} slide={slide} />;
  }

  if (slide.privateNotes?.length) {
    return (
      <PrivateNotes
        match={match}
        notes={slide.privateNotes}
        script={slide.script}
        title={slide.title}
      />
    );
  }

  return (
    <>
      {slide.script?.length ? (
        <ScriptCard eyebrow="Diga em voz alta" title={slide.title}>
          {scriptLines(slide)}
        </ScriptCard>
      ) : null}
      {slide.dawn && (
        <section aria-label="Anúncio público" className="guide-renderer__public">
          <h2>Para anunciar</h2>
          {slide.dawn.eliminatedPlayerIds.length === 0 ? (
            <p>Ninguém morreu durante a noite.</p>
          ) : (
            <ul aria-label="Quem não sobreviveu à noite">
              {slide.dawn.eliminatedPlayerIds.map((playerId) => (
                <li key={playerId}>{playerName(match, playerId)} não sobreviveu à noite.</li>
              ))}
            </ul>
          )}
          {slide.winner && <p>{`Time vencedor: ${winningTeamLabel(slide.winner)}.`}</p>}
        </section>
      )}
    </>
  );
}

function WakeRenderer({ match, slide }: SlideRenderContext) {
  const roleLabel = slide.role ? ROLE_LABELS[slide.role] : "Papel";

  return (
    <div className="guide-renderer">
      {slide.script?.length ? (
        <ScriptCard
          eyebrow={slide.interaction === "timer" ? "Orientação para o mestre" : "Diga em voz alta"}
          title={slide.title}
        >
          {scriptLines(slide)}
        </ScriptCard>
      ) : null}
      {slide.sleepingRole && (
        <p className="guide-renderer__sleeping">
          {ROLE_LABELS[slide.sleepingRole]} volta a dormir.
        </p>
      )}
      {slide.members?.length ? (
        <section aria-label={`Pessoas chamadas: ${roleLabel}`} className="guide-renderer__people">
          <h2>Reconheçam-se</h2>
          <ul aria-label={`${roleLabel} chamados`}>
            {slide.members.map((playerId) => (
              <li key={playerId}>{playerName(match, playerId)}</li>
            ))}
          </ul>
        </section>
      ) : (
        <p className="guide-renderer__empty" role="status">
          Ninguém vivo com esse papel; chamada silenciosa.
        </p>
      )}
    </div>
  );
}

function describeNightAction(match: MatchState, record: NightActionRecord): string {
  const name = (id: string) => playerName(match, id);
  switch (record.action.kind) {
    case "werewolf-attack":
      return `Escolheram eliminar ${name(record.action.targetId)}.`;
    case "bodyguard-protect":
      return `Protegeu ${name(record.action.targetId)}.`;
    case "witch": {
      const actions = [
        record.action.protectTargetId && `Protegeu ${name(record.action.protectTargetId)}.`,
        record.action.eliminateTargetId && `Eliminou ${name(record.action.eliminateTargetId)}.`,
      ].filter(Boolean);
      return actions.length ? actions.join(" ") : "Não usou nenhuma poção.";
    }
    case "seer-investigate":
      return `Investigou ${name(record.action.targetId)}.`;
    case "revealer-denounce":
      return `Denunciou ${name(record.action.targetId)}.`;
    case "spellcaster-silence":
      return `Silenciou ${name(record.action.targetId)}.`;
    case "cupid-link":
      return `Ligou ${name(record.action.firstTargetId)} e ${name(record.action.secondTargetId)}.`;
    case "hooker-sleep":
      return `Dormiu com ${name(record.action.targetId)}.`;
    case "mentalist-compare":
      return `Comparou ${name(record.action.firstTargetId)} e ${name(record.action.secondTargetId)}.`;
    case "priest-protect":
      return `Protegeu ${name(record.action.targetId)}.`;
  }
}

function RecapRenderer({ match, slide }: SlideRenderContext) {
  return (
    <div className="guide-renderer">
      {slide.script?.length ? (
        <ScriptCard eyebrow="Diga em voz alta" title={slide.title}>
          {scriptLines(slide)}
        </ScriptCard>
      ) : null}
      <section aria-label="Ações da noite" className="guide-renderer__recap">
        <h2>Resumo por papel</h2>
        {slide.recap?.length ? (
          <ul>
            {slide.recap.map((record, index) => (
              <li key={`${record.role}:${index}`}>
                <strong>{ROLE_LABELS[record.role]}</strong>
                <span>{describeNightAction(match, record)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p>Nenhuma ação foi registrada nesta noite.</p>
        )}
      </section>
      {slide.privateNotes?.length ? (
        <PrivateNotes
          match={match}
          notes={slide.privateNotes}
          title="Lembrete privado"
        />
      ) : null}
    </div>
  );
}

function TimerRenderer({ match, now, slide }: SlideRenderContext) {
  const timer = slide.timer;
  const elapsedMs = timer?.status === "running" && timer.startedAtMs !== null
    ? Math.max(0, now - timer.startedAtMs)
    : 0;
  const remainingMs = timer?.status === "expired"
    ? 0
    : Math.max(0, (timer?.remainingMs ?? 0) - elapsedMs);
  const expired = timer?.status === "expired" || (timer?.status === "running" && remainingMs === 0);

  useEffect(() => {
    if (expired && typeof navigator !== "undefined") navigator.vibrate?.([120, 80, 120]);
  }, [expired, slide.id]);

  if (!timer) {
    return <p role="alert">O temporizador da discussão não está disponível.</p>;
  }
  if (timer.status === "running" && timer.startedAtMs === null) {
    return <p role="alert">O relógio da discussão está inconsistente; não é possível calcular o tempo.</p>;
  }

  const statusLabel = expired
    ? "Tempo esgotado"
    : timer.status === "running"
      ? "Discussão em andamento"
      : timer.status === "paused"
        ? "Discussão pausada"
        : "Discussão encerrada";

  return (
    <div className={`guide-renderer guide-timer${expired ? " guide-timer--expired" : ""}`}>
      {slide.script?.length ? (
        <ScriptCard eyebrow="Diga em voz alta" title={slide.title}>
          {scriptLines(slide)}
        </ScriptCard>
      ) : null}
      <section aria-label="Cronômetro da discussão" className="guide-timer__clock">
        <TimerRing remainingMs={remainingMs} totalMs={match.dayDurationMinutes * 60_000} />
        <p className="guide-timer__status" role="status">{statusLabel}</p>
      </section>
      {slide.silencedPlayerId && (
        <Chip className="guide-timer__silenced" tone="warning">
          Silenciado: {playerName(match, slide.silencedPlayerId)}
        </Chip>
      )}
    </div>
  );
}

function VoteTallyDetails({
  match,
  tally,
  summary = "Ver contagem (privada)",
}: {
  match: MatchState;
  tally: VoteTally;
  summary?: string;
}) {
  const entries = Object.entries(tally.counts)
    .sort(([firstId, firstCount], [secondId, secondCount]) =>
      secondCount - firstCount || playerName(match, firstId).localeCompare(playerName(match, secondId), "pt-BR"));

  return (
    <details className="guide-vote__tally">
      <summary>{summary}</summary>
      {entries.length || tally.annulVotes ? (
        <ul aria-label="Contagem de votos">
          {entries.map(([playerId, count]) => (
            <li key={playerId}>{playerName(match, playerId)}: {count}</li>
          ))}
          {tally.annulVotes > 0 && <li>Anular: {tally.annulVotes}</li>}
        </ul>
      ) : (
        <p>Nenhum voto registrado.</p>
      )}
    </details>
  );
}

function VoteRecordsDetails({
  match,
  votes,
}: {
  match: MatchState;
  votes: NonNullable<VoteHistoryEntry["votes"]>;
}) {
  return (
    <details className="guide-vote__tally">
      <summary>Ver votos individuais (privados)</summary>
      {votes.length ? (
        <ul aria-label="Votos individuais">
          {votes.map(({ voterId, choice }, index) => (
            <li key={`${voterId}:${index}`}>
              {playerName(match, voterId)}: {voteChoiceLabel(match, choice)}
            </li>
          ))}
        </ul>
      ) : (
        <p>Nenhum voto individual foi registrado.</p>
      )}
    </details>
  );
}

function VotingIntroRenderer({ match, slide }: Pick<SlideRenderContext, "match" | "slide">) {
  const vote = slide.vote;
  if (!vote || vote.index !== undefined) {
    return <p role="alert">A ordem de votação não está disponível.</p>;
  }

  return (
    <div className="guide-renderer guide-vote">
      {slide.script?.length ? (
        <ScriptCard eyebrow="Votação" title={slide.title}>
          {scriptLines(slide)}
        </ScriptCard>
      ) : null}
      <p className="guide-vote__intro">
        {vote.total} {vote.total === 1 ? "pessoa vota" : "pessoas votam"} nesta rodada, na ordem abaixo.
      </p>
      {slide.members?.length ? (
        <ol aria-label="Ordem dos votantes" className="guide-vote__voters">
          {slide.members.map((playerId) => (
            <li key={playerId}>{playerName(match, playerId)}</li>
          ))}
        </ol>
      ) : (
        <p role="alert">A lista de votantes está vazia.</p>
      )}
    </div>
  );
}

function voteChoiceLabel(match: MatchState, choice: VoteChoice): string {
  return choice.kind === "annul"
    ? "Anulou o voto."
    : `Votou em ${playerName(match, choice.playerId)}.`;
}

function VoteRenderer(context: SlideRenderContext) {
  const vote = context.slide.vote;
  if (!vote || vote.index === undefined || !vote.voterId) {
    return <p role="alert">Os dados deste voto não estão disponíveis.</p>;
  }

  if (context.readOnly) {
    if (!vote.recordedChoice) {
      return <p role="alert">O voto registrado não está disponível para revisão.</p>;
    }
    return (
      <section aria-label="Voto registrado" className="guide-vote__recorded">
        <p><strong>{playerName(context.match, vote.voterId)}</strong> {voteChoiceLabel(context.match, vote.recordedChoice)}</p>
      </section>
    );
  }

  if (!vote.candidateIds) {
    return <p role="alert">Os candidatos desta votação não estão disponíveis.</p>;
  }

  const options: ChoiceOption[] = [
    { value: "vote:annul", label: "Anular", description: "Não escolher nenhum candidato." },
    ...vote.candidateIds.map((playerId) => ({
      value: `vote:player:${playerId}`,
      label: playerName(context.match, playerId),
      description: "Vivo",
    })),
  ];
  const selectedValue = context.payload.choice?.kind === "annul"
    ? "vote:annul"
    : context.payload.choice?.kind === "player"
      ? `vote:player:${context.payload.choice.playerId}`
      : null;

  return (
    <div className="guide-renderer guide-vote">
      {context.slide.script?.length ? (
        <ScriptCard eyebrow="Voto secreto" title={context.slide.title}>
          {scriptLines(context.slide)}
        </ScriptCard>
      ) : null}
      <p className="guide-vote__voter">
        Voto de <strong>{playerName(context.match, vote.voterId)}</strong>
      </p>
      <fieldset className="guide-vote__fieldset" disabled={context.busy}>
        <ChoiceGrid
          label="Escolha o voto"
          onValueChange={(value) => {
            const choice: VoteChoice = value === "vote:annul"
              ? { kind: "annul" }
              : { kind: "player", playerId: value.slice("vote:player:".length) };
            context.setPayload({ ...context.payload, choice });
          }}
          options={options}
          value={selectedValue}
        />
      </fieldset>
      {context.payload.choice && (
        <AckStrip tone="success">
          {`${playerName(context.match, vote.voterId)} ${voteChoiceLabel(context.match, context.payload.choice)}`}
        </AckStrip>
      )}
      {vote.tally && (
        <VoteTallyDetails match={context.match} summary="Ver contagem parcial (privada)" tally={vote.tally} />
      )}
    </div>
  );
}

function describeVoteOutcome(match: MatchState, entry: VoteHistoryEntry): string {
  switch (entry.outcome) {
    case "annulled-majority":
      return "A maioria anulou a votação; ninguém foi exilado.";
    case "annulled-tie":
      return "A votação terminou empatada; ninguém foi exilado.";
    case "annulled-plurality":
      return "A votação foi anulada; ninguém foi exilado.";
    case "exiled":
      return entry.exiledPlayerId
        ? `${playerName(match, entry.exiledPlayerId)} saiu da partida. Não revele o papel.`
        : "O resultado indica um exílio, mas a pessoa não está disponível.";
  }
}

function VoteResultRenderer({ match, slide }: SlideRenderContext) {
  const result = slide.voteResult;
  if (!result) {
    return <p role="alert">O resultado da votação não está disponível.</p>;
  }
  if (result.outcome === "exiled" && !result.exiledPlayerId) {
    return <p role="alert">O resultado indica um exílio, mas a pessoa não está disponível.</p>;
  }
  const linkedIds = result.linkedEliminatedPlayerIds ?? [];

  return (
    <div className="guide-renderer guide-vote-result">
      {slide.script?.length ? (
        <ScriptCard eyebrow="Anúncio" title={slide.title}>
          {scriptLines(slide)}
        </ScriptCard>
      ) : null}
      <section aria-label="Desfecho da votação" className="guide-vote-result__outcome">
        <h2>Para anunciar</h2>
        <p>{describeVoteOutcome(match, result)}</p>
        {linkedIds.length > 0 && (
          <p>
            {linkedIds.map((playerId) => playerName(match, playerId)).join(", ")} também saiu por causa do vínculo.
          </p>
        )}
        {slide.winner && <p>{`Time vencedor: ${winningTeamLabel(slide.winner)}.`}</p>}
      </section>
      <section aria-label="Apuração" className="guide-vote-result__tally">
        <h2>Apuração</h2>
        <VoteTallyDetails
          match={match}
          summary="Ver votos apurados"
          tally={{ counts: result.counts, annulVotes: result.annulVotes }}
        />
        {result.votes && <VoteRecordsDetails match={match} votes={result.votes} />}
      </section>
    </div>
  );
}

export function describeHistoryEntry(match: MatchState, entry: MatchState["history"][number]): string {
  if (entry.type === "night-resolved") {
    const eliminated = entry.eliminatedPlayerIds.map((id) => playerName(match, id));
    const announcement = eliminated.length
      ? `Noite ${entry.round}: ${eliminated.join(", ")} não sobreviveu.`
      : `Noite ${entry.round}: ninguém morreu.`;
    const actions = entry.actions.map(
      (record) => `${ROLE_LABELS[record.role]}: ${describeNightAction(match, record)}`,
    );
    const notes = [
      actions.length ? `Ações: ${actions.join(" ")}` : undefined,
      entry.protectedPlayerIds.length
        ? `Protegidos: ${entry.protectedPlayerIds.map((id) => playerName(match, id)).join(", ")}.`
        : undefined,
      entry.blockedAttackTargetIds.length
        ? `Ataques bloqueados contra: ${entry.blockedAttackTargetIds.map((id) => playerName(match, id)).join(", ")}.`
        : undefined,
      entry.convertedPlayerIds?.length
        ? `Convertidos: ${entry.convertedPlayerIds.map((id) => playerName(match, id)).join(", ")}.`
        : undefined,
      entry.pendingCursedConversionPlayerIds?.length
        ? `Conversão pendente para: ${entry.pendingCursedConversionPlayerIds.map((id) => playerName(match, id)).join(", ")}.`
        : undefined,
    ].filter((note): note is string => note !== undefined);
    return [announcement, ...notes].join(" ");
  }

  const outcome = describeVoteOutcome(match, entry);
  const linked = entry.linkedEliminatedPlayerIds ?? [];
  const votes = entry.votes?.length
    ? ` Votos: ${entry.votes.map(({ voterId, choice }) =>
      `${playerName(match, voterId)} → ${choice.kind === "annul" ? "Anular" : playerName(match, choice.playerId)}`,
    ).join("; ")}.`
    : "";
  return `Votação da rodada ${entry.round}: ${outcome}${
    linked.length ? ` ${linked.map((id) => playerName(match, id)).join(", ")} também saiu por causa do vínculo.` : ""
  }${votes}`;
}

function buildSummaryText(match: MatchState, winningTeam = match.winner): string {
  const winner = winningTeamLabel(winningTeam);
  return [
    `Werewolf Moderator — ${match.name}`,
    `Vencedor: ${winner}.`,
    ...match.history.map((entry) => describeHistoryEntry(match, entry)),
  ].join("\n");
}

function SummaryRenderer(context: SlideRenderContext) {
  const [showRoles, setShowRoles] = useState(false);
  const [shareStatus, setShareStatus] = useState("");
  const winner = context.match.winner ?? context.slide.summary?.winner;
  const summary = buildSummaryText(context.match, winner);

  async function shareSummary() {
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: `Resumo — ${context.match.name}`, text: summary });
        setShareStatus("Resumo compartilhado.");
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(summary);
        setShareStatus("Resumo copiado.");
      } else {
        setShareStatus("Compartilhamento indisponível neste navegador; copie o texto abaixo.");
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      setShareStatus(`Não foi possível compartilhar o resumo: ${message}`);
    }
  }

  return (
    <div className="guide-renderer guide-summary">
      {context.slide.script?.length ? (
        <ScriptCard eyebrow="Fim de jogo" title={context.slide.title}>
          {scriptLines(context.slide)}
        </ScriptCard>
      ) : null}
      <AckStrip className="guide-summary__winner" tone={winner ? "success" : "warning"}>
        {`Time vencedor: ${winningTeamLabel(winner)}.`}
      </AckStrip>
      <section aria-label="Papéis da partida" className="guide-summary__roles">
        <Button
          aria-expanded={showRoles}
          aria-controls="guide-summary-roles"
          onClick={() => setShowRoles((visible) => !visible)}
          variant="secondary"
        >
          {showRoles ? "Ocultar papéis" : "Revelar papéis"}
        </Button>
        <ul hidden={!showRoles} id="guide-summary-roles">
          {context.match.players.map((player) => (
            <li key={player.id}>
              <strong>{player.name}</strong>
              <span>{ROLE_LABELS[player.role]}</span>
            </li>
          ))}
        </ul>
      </section>
      <section aria-label="Linha do tempo" className="guide-summary__timeline">
        <h2>Partida por rodada</h2>
        {context.match.history.length ? (
          <ol>
            {context.match.history.map((entry, index) => (
              <li key={`${entry.type}:${entry.round}:${index}`}>
                {describeHistoryEntry(context.match, entry)}
              </li>
            ))}
          </ol>
        ) : (
          <p>Não há acontecimentos registrados no histórico.</p>
        )}
      </section>
      <section aria-label="Compartilhar resumo" className="guide-summary__share">
        <h2>Compartilhe a partida</h2>
        <textarea aria-label="Resumo para compartilhar" readOnly rows={5} value={summary} />
        <Button disabled={context.busy} onClick={() => void shareSummary()} variant="secondary">
          Compartilhar resumo
        </Button>
        {shareStatus && <p role="status">{shareStatus}</p>}
      </section>
      {context.onReplay && (
        <>
          <Button disabled={context.busy} onClick={context.onReplay}>
            Jogar novamente com as mesmas pessoas
          </Button>
          <Button
            disabled={context.busy}
            onClick={() => {
              window.location.hash = `#/distribuicao/${encodeURIComponent(context.match.id)}`;
            }}
            variant="secondary"
          >
            Jogar novamente e editar participantes
          </Button>
        </>
      )}
    </div>
  );
}

function GateRenderer({ match, slide }: SlideRenderContext) {
  return (
    <div className="guide-renderer">
      {slide.script?.length ? (
        <ScriptCard eyebrow="Portão da partida" title={slide.title}>
          {scriptLines(slide)}
        </ScriptCard>
      ) : null}
      {slide.vote?.remaining !== undefined && (
        <p className="guide-vote__decision">
          {slide.vote.remaining > 0
            ? `Faltavam ${slide.vote.remaining} voto${slide.vote.remaining === 1 ? "" : "s"}; o resultado não pode mais mudar.`
            : "Todos os votos foram registrados; a apuração está pronta."}
        </p>
      )}
      <p className="guide-renderer__gate" role="note">
        Avance pelo botão abaixo quando estiver pronto.
      </p>
      {slide.vote?.tally && (
        <VoteTallyDetails match={match} tally={slide.vote.tally} />
      )}
    </div>
  );
}

function RevealRenderer({ match, slide }: SlideRenderContext) {
  const reveal = slide.reveal;
  if (!reveal) {
    return <p role="alert">O resultado secreto desta etapa não está disponível.</p>;
  }

  let content: ReactNode;
  switch (reveal.kind) {
    case "seer":
      if (!reveal.result) {
        return <p role="alert">O resultado da investigação não está disponível.</p>;
      }
      content = (
        <>
          <p className="guide-reveal__result">
            <strong>{playerName(match, reveal.result.targetId)}</strong>
            {reveal.result.isWerewolf ? " é Lobisomem." : " não é Lobisomem."}
          </p>
          {slide.script?.map((line, index) => <p key={`${index}:${line}`}>{line}</p>)}
        </>
      );
      break;
    case "mentalist":
      if (!reveal.result) {
        return <p role="alert">O resultado da comparação não está disponível.</p>;
      }
      content = (
        <>
          <p className="guide-reveal__result">
            <strong>
              {playerName(match, reveal.result.firstTargetId)} e{" "}
              {playerName(match, reveal.result.secondTargetId)}
            </strong>
            {reveal.result.sameTeam ? " pertencem ao mesmo time." : " pertencem a times diferentes."}
          </p>
          {slide.script?.map((line, index) => <p key={`${index}:${line}`}>{line}</p>)}
        </>
      );
      break;
    case "cursed":
      if (reveal.playerIds.length === 0) {
        return <p role="alert">A pessoa aguardando o despertar não está disponível.</p>;
      }
      content = (
        <>
          <p>Chame discretamente:</p>
          <ul aria-label="Pessoas para despertar">
            {reveal.playerIds.map((playerId) => (
              <li key={playerId}>{playerName(match, playerId)}</li>
            ))}
          </ul>
        </>
      );
      break;
  }

  return (
    <SecretCard className="guide-reveal" title={slide.title}>
      <p className="guide-renderer__private-label">
        <LockKeyhole aria-hidden="true" size={18} />
        <span>Só você vê — não anuncie à vila.</span>
      </p>
      {content}
    </SecretCard>
  );
}

function recordedDraft(action: NightAction): NightCallDraft {
  switch (action.kind) {
    case "werewolf-attack":
    case "bodyguard-protect":
    case "seer-investigate":
    case "revealer-denounce":
    case "spellcaster-silence":
    case "hooker-sleep":
    case "priest-protect":
      return { target: action.targetId };
    case "witch":
      return { protect: action.protectTargetId, eliminate: action.eliminateTargetId };
    case "cupid-link":
    case "mentalist-compare":
      return { first: action.firstTargetId, second: action.secondTargetId };
  }
}

function slotLabel(role: NightRole, slot: NightCallSlot): string {
  return CHARACTER_GUIDES[role].input?.labels[slot.id] ?? slot.label;
}

function slotOptions(match: MatchState, slot: NightCallSlot): ChoiceOption[] {
  return slot.options.map((option) => {
    const player = match.players.find((candidate) => candidate.id === option.playerId);
    if (!player) {
      throw new Error(`O alvo ${option.playerId} não pertence à partida.`);
    }
    return {
      value: player.id,
      label: player.name,
      description: player.status === "alive"
        ? "Vivo"
        : player.status === "dead"
          ? "Eliminado"
          : "Exilado",
      ...(option.allowed ? {} : { disabledReason: option.reason ?? "Indisponível." }),
    };
  });
}

function updateSlot(
  context: SlideRenderContext,
  slotId: NightCallSlotId,
  value: string | undefined,
) {
  const next = { ...context.payload, [slotId]: value };
  const partner: Partial<Record<NightCallSlotId, NightCallSlotId>> = {
    first: "second",
    second: "first",
    protect: "eliminate",
    eliminate: "protect",
  };
  const partnerId = partner[slotId];
  if (value !== undefined && partnerId && next[partnerId] === value) {
    next[partnerId] = undefined;
  }
  context.setPayload(next);
}

function RecordedChoice({
  match,
  role,
  slide,
}: {
  match: MatchState;
  role: NightRole;
  slide: Slide;
}) {
  const draft = slide.recordedAction ? recordedDraft(slide.recordedAction) : {};
  const entries = Object.entries(draft).filter(
    (entry): entry is [NightCallSlotId, string] => entry[1] !== undefined,
  );
  const labels = CHARACTER_GUIDES[role].input?.labels;

  return (
    <section aria-label="Escolha registrada" className="guide-choice__recorded">
      {entries.length === 0 ? (
        <p>Nenhuma ação foi registrada.</p>
      ) : (
        <ul>
          {entries.map(([slotId, playerId]) => (
            <li key={slotId}>
              <strong>{labels?.[slotId] ?? slotId}:</strong> {playerName(match, playerId)}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function SlotChoice({
  context,
  role,
  slot,
  selectedValue,
}: {
  context: SlideRenderContext;
  role: NightRole;
  slot: NightCallSlot;
  selectedValue: string | undefined;
}) {
  const label = slotLabel(role, slot);
  const selectedPlayer = context.match.players.find((player) => player.id === selectedValue);

  return (
    <section aria-label={label} className="guide-choice__slot">
      <h2>{label}</h2>
      {slot.exhausted ? (
        <p className="guide-choice__exhausted" role="status">Este poder já foi usado nesta partida.</p>
      ) : (
        <fieldset className="guide-choice__fieldset" disabled={context.busy}>
          <ChoiceGrid
            label={`Escolha: ${label.toLocaleLowerCase()}`}
            onValueChange={(value) => updateSlot(context, slot.id, value)}
            options={slotOptions(context.match, slot)}
            value={selectedValue ?? null}
          />
        </fieldset>
      )}
      {selectedPlayer && (
        <AckStrip className="guide-choice__selection" tone="success">
          Selecionado: {selectedPlayer.name}
        </AckStrip>
      )}
    </section>
  );
}

function OneChoiceRenderer({
  context,
  role,
  slot,
  optional,
}: {
  context: SlideRenderContext;
  role: NightRole;
  slot: NightCallSlot;
  optional: boolean;
}) {
  const selectedValue = context.payload[slot.id];
  return (
    <div className="guide-renderer guide-choice">
      {CHARACTER_GUIDES[role].input?.helper && (
        <p className="guide-choice__helper">{CHARACTER_GUIDES[role].input.helper}</p>
      )}
      <SlotChoice context={context} role={role} selectedValue={selectedValue} slot={slot} />
      {optional && (
        <Button
          aria-pressed={selectedValue === undefined}
          disabled={context.busy}
          onClick={() => updateSlot(context, slot.id, undefined)}
          variant={selectedValue === undefined ? "secondary" : "tertiary"}
        >
          Não usar esta ação
        </Button>
      )}
    </div>
  );
}

function TwoChoiceRenderer({
  context,
  role,
  slots,
}: {
  context: SlideRenderContext;
  role: NightRole;
  slots: NightCallSlot[];
}) {
  const first = slots.find((slot) => slot.id === "first");
  const second = slots.find((slot) => slot.id === "second");
  if (!first || !second) return <p role="alert">Os dois espaços de escolha não estão disponíveis.</p>;

  return (
    <div className="guide-renderer guide-choice">
      {CHARACTER_GUIDES[role].input?.helper && (
        <p className="guide-choice__helper">{CHARACTER_GUIDES[role].input.helper}</p>
      )}
      <SlotChoice context={context} role={role} selectedValue={context.payload.first} slot={first} />
      {context.payload.first !== undefined && (
        <SlotChoice context={context} role={role} selectedValue={context.payload.second} slot={second} />
      )}
    </div>
  );
}

function WitchChoiceRenderer({
  context,
  slots,
}: {
  context: SlideRenderContext;
  slots: NightCallSlot[];
}) {
  const protect = slots.find((slot) => slot.id === "protect");
  const eliminate = slots.find((slot) => slot.id === "eliminate");
  if (!protect || !eliminate) return <p role="alert">Os poderes da Bruxa não estão disponíveis.</p>;

  const noPowerSelected = context.payload.protect === undefined && context.payload.eliminate === undefined;
  const selectedPowers = [
    context.payload.protect !== undefined
      ? `proteção para ${playerName(context.match, context.payload.protect)}`
      : undefined,
    context.payload.eliminate !== undefined
      ? `eliminação de ${playerName(context.match, context.payload.eliminate)}`
      : undefined,
  ].filter((selection): selection is string => selection !== undefined);
  return (
    <div className="guide-renderer guide-choice">
      {CHARACTER_GUIDES.witch.input?.helper && (
        <p className="guide-choice__helper">{CHARACTER_GUIDES.witch.input.helper}</p>
      )}
      <div className="guide-choice__witch">
        <div className="guide-choice__power">
          <SlotChoice context={context} role="witch" selectedValue={context.payload.protect} slot={protect} />
          {context.payload.protect !== undefined && (
            <Button
              disabled={context.busy}
              onClick={() => updateSlot(context, "protect", undefined)}
              variant="tertiary"
            >
              Não usar proteção
            </Button>
          )}
        </div>
        <div className="guide-choice__power">
          <SlotChoice context={context} role="witch" selectedValue={context.payload.eliminate} slot={eliminate} />
          {context.payload.eliminate !== undefined && (
            <Button
              disabled={context.busy}
              onClick={() => updateSlot(context, "eliminate", undefined)}
              variant="tertiary"
            >
              Não usar eliminação
            </Button>
          )}
        </div>
      </div>
      <Button
        aria-pressed={noPowerSelected}
        disabled={context.busy}
        onClick={() => context.setPayload({
          ...context.payload,
          protect: undefined,
          eliminate: undefined,
        })}
        variant={noPowerSelected ? "secondary" : "tertiary"}
      >
        Não usar nenhum poder
      </Button>
      {noPowerSelected ? (
        <Chip tone="neutral">Nenhuma poção selecionada</Chip>
      ) : (
        <AckStrip tone="success">{`Poderes selecionados: ${selectedPowers.join(" e ")}`}</AckStrip>
      )}
    </div>
  );
}

function ChooseRenderer(context: SlideRenderContext) {
  const role = NIGHT_ROLE_ORDER.find((candidate) => candidate === context.slide.role);
  const guide = role ? CHARACTER_GUIDES[role] : undefined;
  if (!role || !guide?.input) {
    return <p role="alert">Não foi possível carregar as opções deste papel.</p>;
  }
  const callInstructions = (
    <>
      {context.slide.script?.length ? (
        <ScriptCard eyebrow="Chamada da função" title={ROLE_LABELS[role]}>
          {scriptLines(context.slide)}
        </ScriptCard>
      ) : null}
      {context.slide.sleepingRole && (
        <p className="guide-renderer__sleeping">
          {ROLE_LABELS[context.slide.sleepingRole]} volta a dormir.
        </p>
      )}
      {context.slide.members?.length ? (
        <section aria-label={`Pessoas chamadas: ${ROLE_LABELS[role]}`} className="guide-renderer__people">
          <h2>Reconheçam-se</h2>
          <ul aria-label={`${ROLE_LABELS[role]} chamados`}>
            {context.slide.members.map((playerId) => (
              <li key={playerId}>{playerName(context.match, playerId)}</li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
  if (context.readOnly) {
    return (
      <div className="guide-renderer guide-choice">
        {callInstructions}
        <RecordedChoice match={context.match} role={role} slide={context.slide} />
      </div>
    );
  }

  const description = describeNightCall(context.match, role, context.payload);
  const slots = description.slots;
  let choice: ReactNode;
  switch (context.slide.interaction) {
    case "choose-one":
    case "optional": {
      const slot = slots[0];
      if (!slot) return <p role="alert">O espaço de escolha deste papel não está disponível.</p>;
      choice = (
        <OneChoiceRenderer
          context={context}
          role={role}
          slot={slot}
          optional={context.slide.interaction === "optional"}
        />
      );
      break;
    }
    case "choose-two":
      choice = <TwoChoiceRenderer context={context} role={role} slots={slots} />;
      break;
    case "dual-power":
      choice = <WitchChoiceRenderer context={context} slots={slots} />;
      break;
    default:
      return <p role="alert">O tipo de escolha deste papel não é compatível.</p>;
  }
  return (
    <div className="guide-renderer guide-choice">
      {callInstructions}
      {choice}
    </div>
  );
}

function RecoverRenderer({ slide }: SlideRenderContext) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ tone: "success" | "warning"; text: string }>();

  async function exportBackup() {
    setBusy(true);
    setStatus(undefined);
    try {
      const count = await downloadBackup();
      setStatus({ tone: "success", text: `Backup de ${count} partida(s) exportado.` });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      setStatus({ tone: "warning", text: `Não foi possível exportar o backup: ${message}` });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="guide-renderer guide-recover">
      <ScriptCard eyebrow="Recuperação" title={slide.title}>{scriptLines(slide)}</ScriptCard>
      <div className="guide-recover__actions">
        <Button disabled={busy} loading={busy} onClick={() => void exportBackup()}>Exportar backup</Button>
        <a className="guide-recover__link" href="#/biblioteca">Voltar à Biblioteca</a>
      </div>
      {status && (
        <AckStrip tone={status.tone}>{status.text}</AckStrip>
      )}
    </div>
  );
}

/** Renderers padrão das etapas do guia, incluindo as escolhas noturnas. */
export function renderGuideSlide(context: SlideRenderContext) {
  switch (context.slide.kind) {
    case "narration":
      return <NarrationRenderer {...context} />;
    case "wake":
      return <WakeRenderer {...context} />;
    case "recap":
      return <RecapRenderer {...context} />;
    case "gate":
      return <GateRenderer {...context} />;
    case "reveal":
      return <RevealRenderer {...context} />;
    case "timer":
      return <TimerRenderer {...context} />;
    case "vote":
      return <VoteRenderer {...context} />;
    case "result":
      return <VoteResultRenderer {...context} />;
    case "summary":
      return <SummaryRenderer {...context} />;
    case "choose":
      return <ChooseRenderer {...context} />;
    case "recover":
      return <RecoverRenderer {...context} />;
    default:
      return null;
  }
}
