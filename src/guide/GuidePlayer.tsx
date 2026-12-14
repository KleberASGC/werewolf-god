import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMatchSession } from "../app/use-match-session";
import { getRoleCounts } from "../app/app-helpers";
import type { MatchState } from "../domain/match";
import { createMatch } from "../domain/match-setup";
import { ROLE_LABELS } from "../domain/ruleset-v1";
import { AckStrip, ConfirmSheet, ScriptCard } from "../ui/feedback-components";
import { PhaseStepper, ProgressRail } from "../ui/progress-components";
import { Button, Chip, type ChipTone } from "../ui/primitives";
import { SlideTransition, type SlideDirection } from "../ui/slide-transition";
import type { ThemeName } from "../ui/theme-color";
import { buildDeck } from "./deck";
import { renderGuideSlide } from "./renderers/guide-renderers";
import { GuideMenu } from "./GuideMenu";
import {
  useBackNavigationGuard,
  useGuideKeyboard,
  useThemeColor,
  useWakeLock,
} from "./guide-hooks";
import type { Slide, SlideActionId, SlideCommit, SlidePayload, SlidePhase, Tier } from "./slide";

export interface SlideRenderContext {
  slide: Slide;
  match: MatchState;
  /** Relógio local, atualizado enquanto a discussão corre. */
  now: number;
  /** Slide já concluído: exibido apenas para revisão. */
  readOnly: boolean;
  /** Um salvamento está em andamento; ações ficam desabilitadas. */
  busy: boolean;
  /** Seleção ainda não confirmada deste slide. */
  payload: SlidePayload;
  setPayload: (payload: SlidePayload) => void;
  onReplay?: () => void;
}

export interface GuidePlayerProps {
  initialMatch: MatchState;
  /** Corpo do slide; sem ele, exibe apenas o texto "Diga em voz alta". */
  renderSlide?: (context: SlideRenderContext) => ReactNode;
  /** Chamado após confirmar "Sair da partida?". */
  onExit?: () => void;
  keepAwake?: boolean;
  /** Intervalo em que toques após um commit são ignorados (toque duplo). */
  commitCooldownMs?: number;
  disableAnimation?: boolean;
}

const THEME_BY_PHASE: Record<SlidePhase, ThemeName> = {
  setup: "dusk",
  night: "night",
  dawn: "day",
  day: "day",
  vote: "day",
  end: "dusk",
};

const MACRO_STEPS = ["Noite", "Amanhecer", "Discussão", "Votação"] as const;
const MACRO_INDEX: Partial<Record<SlidePhase, number>> = { night: 0, dawn: 1, day: 2, vote: 3 };

const ACTION_LABELS: Record<SlideActionId, string> = {
  "end-discussion": "Encerrar discussão",
  "skip-voting": "Pular votação",
};

const NO_PAYLOAD: SlidePayload = {};
const DEFAULT_CONSEQUENCE = "Não poderá ser alterado.";

function describeSlideType(slide: Slide): { label: string; tone: ChipTone } {
  if (slide.kind === "reveal" && slide.reveal && slide.reveal.kind !== "cursed") {
    return { label: "Resultado secreto", tone: "warning" };
  }
  switch (slide.tier) {
    case "decision":
      return { label: "Sua decisão", tone: "info" };
    case "irreversible":
      return { label: "Ação definitiva", tone: "danger" };
    case "ack":
      return { label: "Reconhecer", tone: "success" };
    default:
      return { label: "Informativo", tone: "neutral" };
  }
}

function needsConfirmation(tier: Tier): boolean {
  return tier === "decision" || tier === "irreversible";
}

function primaryLabel(slide: Slide): string {
  if (slide.kind === "timer") {
    switch (slide.timer?.status) {
      case "running":
        return "Pausar discussão";
      case "paused":
        return "Retomar discussão";
      case "ended":
      case "expired":
        return "Iniciar votação";
    }
  }
  if (slide.kind === "result" && slide.commit && slide.voteResult) {
    return `Começar a noite ${slide.voteResult.round + 1}`;
  }
  if (!slide.commit) return "Próximo";
  if (slide.tier === "decision") return "Confirmar";
  if (slide.tier === "irreversible") return "Concluir";
  return "Próximo";
}

function dryRun(commit: SlideCommit, match: MatchState, payload: SlidePayload): string | undefined {
  try {
    commit.run(match, payload);
    return undefined;
  } catch (error: unknown) {
    return error instanceof Error ? error.message : String(error);
  }
}

function SlideHeading({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);

  return (
    <h1 className="guide-player__title" ref={ref} tabIndex={-1}>
      {children}
    </h1>
  );
}

function DefaultSlideBody({ slide }: { slide: Slide }) {
  if (!slide.script?.length) return null;
  return (
    <ScriptCard eyebrow="Diga em voz alta" title={slide.title}>
      {slide.script.map((line) => <p key={line}>{line}</p>)}
    </ScriptCard>
  );
}

export function GuidePlayer({
  commitCooldownMs = 400,
  disableAnimation,
  initialMatch,
  keepAwake = true,
  onExit = () => {
    window.location.hash = "#/biblioteca";
  },
  renderSlide,
}: GuidePlayerProps) {
  const session = useMatchSession(initialMatch);
  const { match, now, persist, storageError, storageStatus, transition } = session;
  const [viewId, setViewId] = useState<string>();
  const [direction, setDirection] = useState<SlideDirection>("forward");
  const [payloads, setPayloads] = useState<Record<string, SlidePayload>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [sheet, setSheet] = useState<string | null>(null);
  const [restartPending, setRestartPending] = useState(false);
  const lastCommitAtRef = useRef(0);

  const deck = useMemo(() => buildDeck(match), [match]);
  const liveStart = deck.findIndex((slide) => slide.status === "live");
  const requestedIndex = viewId === undefined
    ? -1
    : deck.findIndex((slide) => slide.id === viewId && slide.status !== "future");
  const viewIndex = requestedIndex >= 0 ? requestedIndex : liveStart;
  const slide = viewIndex >= 0 ? deck[viewIndex] : undefined;

  const theme = slide ? THEME_BY_PHASE[slide.phase] : "dusk";
  const payload = (slide && payloads[slide.id]) || NO_PAYLOAD;
  const saving = storageStatus === "saving";
  const readOnly = slide?.status === "past";
  const commit = slide?.commit;
  const storageBlock = storageStatus === "error"
    ? `Não foi possível salvar: ${storageError || "falha no armazenamento."}`
    : undefined;
  const preconditionError = useMemo(
    () => (commit ? dryRun(commit, match, payload) : undefined),
    [commit, match, payload],
  );
  const blockedReason = storageBlock ?? preconditionError;
  const canAdvance = commit !== undefined ||
    (viewIndex >= 0 && viewIndex + 1 < deck.length && deck[viewIndex + 1].status !== "future");
  const canGoBack = viewIndex > 0;
  const confirmationRequired = slide !== undefined && commit !== undefined && needsConfirmation(slide.tier);
  const sheetOpen = sheet !== null;

  useThemeColor(theme);
  useWakeLock(keepAwake);

  useEffect(() => {
    if (restartPending && storageStatus === "saved") {
      window.location.hash = `#/distribuicao/${encodeURIComponent(match.id)}`;
    }
  }, [match.id, restartPending, storageStatus]);

  function goTo(index: number, nextDirection: SlideDirection) {
    setNotice(null);
    setDirection(nextDirection);
    setViewId(deck[index]?.id);
  }

  function goBack() {
    if (canGoBack) goTo(viewIndex - 1, "backward");
  }

  function runCommit(target: SlideCommit, summary: string) {
    if (Date.now() - lastCommitAtRef.current < commitCooldownMs) return;
    if (!transition((current) => target.run(current, payload))) return;
    lastCommitAtRef.current = Date.now();
    navigator.vibrate?.(30);
    setNotice(summary);
    setDirection("forward");
    setViewId(undefined);
    setPayloads({});
  }

  function commitSummary(target: SlideCommit): string {
    return target.confirm?.summary(match, payload) ?? "Registrado";
  }

  function activatePrimary() {
    if (!slide || !canAdvance || saving) return;
    if (!commit) {
      goTo(viewIndex + 1, "forward");
    } else if (!blockedReason) {
      if (confirmationRequired) setSheet("commit");
      else runCommit(commit, commitSummary(commit));
    }
  }

  useGuideKeyboard({ back: goBack, disabled: sheetOpen, next: activatePrimary });
  useBackNavigationGuard(() => {
    if (canGoBack) goBack();
    else setSheet("exit");
  });

  if (!slide) {
    return (
      <section className="guide-player" data-theme="dusk">
        <div className="guide-player__stage">
          <h1 className="guide-player__title">Não foi possível exibir esta partida</h1>
          <p role="alert">O estado salvo não corresponde a nenhuma etapa do guia.</p>
          <Button onClick={onExit} variant="secondary">Sair da partida</Button>
        </div>
      </section>
    );
  }

  const type = describeSlideType(slide);
  const macroIndex = MACRO_INDEX[slide.phase];
  const unsaved = storageStatus !== "saved";
  const consequence = commit?.confirm?.consequence ?? DEFAULT_CONSEQUENCE;
  const renderContext: SlideRenderContext = {
    slide,
    match,
    now,
    readOnly: Boolean(readOnly),
    busy: saving,
    payload,
    setPayload: (next) => setPayloads((current) => ({ ...current, [slide.id]: next })),
    onReplay: () => {
      const replay = transition(() => {
        return createMatch({
          id: initialMatch.id,
          name: initialMatch.name,
          players: initialMatch.players.map(({ id, name }) => ({ id, name })),
          roleCounts: getRoleCounts(initialMatch.players),
          dayDurationMinutes: initialMatch.dayDurationMinutes,
        });
      });
      if (replay) {
        setViewId(undefined);
        setPayloads({});
      }
    },
  };
  function restartMatch() {
    const restarted = transition((current) => createMatch({
      id: current.id,
      name: current.name,
      players: current.players.map(({ id, name }) => ({ id, name })),
      roleCounts: getRoleCounts(current.players),
      dayDurationMinutes: current.dayDurationMinutes,
    }));
    if (restarted) {
      setRestartPending(true);
      setViewId(undefined);
      setPayloads({});
    }
  }
  const body = renderSlide
    ? renderSlide(renderContext)
    : renderGuideSlide(renderContext) ?? <DefaultSlideBody slide={slide} />;

  const primaryButton = (
    <Button
      disabled={Boolean(commit && blockedReason)}
      disabledReason={commit ? blockedReason : undefined}
      loading={saving}
      onClick={confirmationRequired ? undefined : activatePrimary}
    >
      {primaryLabel(slide)}
    </Button>
  );

  return (
    <section
      aria-label="Guia da partida"
      className="guide-player"
      data-phase={slide.phase}
      data-theme={theme}
    >
      <header className="guide-player__bar">
        {macroIndex !== undefined && (
          <PhaseStepper currentIndex={macroIndex} steps={MACRO_STEPS} />
        )}
        <div className="guide-player__status">
          <GuideMenu
            match={match}
            onExit={() => setSheet("exit")}
            onRestart={restartMatch}
            restartDisabled={storageStatus !== "saved"}
            theme={theme}
          />
          <span className="guide-player__save" data-status={storageStatus} role="status">
            {storageStatus === "saved" ? "Salvo" : storageStatus === "saving" ? "Salvando…" : "Erro ao salvar"}
          </span>
          {storageStatus === "error" && (
            <Button onClick={() => persist()} variant="secondary">Tentar novamente</Button>
          )}
          <ConfirmSheet
            cancelLabel="Ficar"
            confirmLabel="Sair"
            consequence={unsaved
              ? "Há alterações ainda não salvas: sair agora pode perdê-las."
              : "Você poderá retomar a partida pela biblioteca."}
            onConfirm={onExit}
            onOpenChange={(open) => setSheet(open ? "exit" : null)}
            open={sheet === "exit"}
            summary="O progresso fica salvo neste aparelho."
            theme={theme}
            title="Sair da partida?"
            trigger={<Button variant="tertiary">Sair</Button>}
            variant={unsaved ? "danger" : "default"}
          />
        </div>
        <ProgressRail
          currentIndex={viewIndex}
          label="Etapas desta fase"
          onSelect={(index) => goTo(index, "backward")}
          steps={deck.map((entry) => entry.title)}
        />
      </header>

      <p aria-live="polite" className="guide-player__sr-only">
        {`Passo ${viewIndex + 1} de ${deck.length}: ${slide.title}`}
      </p>

      <div className="guide-player__stage">
        <SlideTransition
          direction={direction}
          disableAnimation={disableAnimation}
          slideKey={slide.id}
        >
          <article className="guide-player__slide" data-kind={slide.kind}>
            <div className="guide-player__chips">
              <Chip tone={type.tone}>{type.label}</Chip>
              {slide.role && <Chip>{ROLE_LABELS[slide.role]}</Chip>}
              {readOnly && <Chip tone="neutral">Somente leitura</Chip>}
            </div>
            <SlideHeading>{slide.title}</SlideHeading>
            {notice && !readOnly && <AckStrip tone="success">{`Registrado: ${notice}`}</AckStrip>}
            {readOnly && (
              <AckStrip tone="info">Registrado ✓ — não pode ser alterado.</AckStrip>
            )}
            {session.error && <p className="guide-player__error" role="alert">{session.error}</p>}
            {body}
          </article>
        </SlideTransition>
      </div>

      <footer className="guide-player__actions">
        {!readOnly && slide.actions?.map((action) => (
          <ConfirmSheet
            confirmLabel="Confirmar"
            consequence={action.commit.confirm?.consequence ?? DEFAULT_CONSEQUENCE}
            key={action.id}
            onConfirm={() => runCommit(action.commit, commitSummary(action.commit))}
            onOpenChange={(open) => setSheet(open ? action.id : null)}
            open={sheet === action.id}
            summary={commitSummary(action.commit)}
            theme={theme}
            title="Confirmar ação"
            trigger={
              <Button disabled={saving || storageStatus === "error"} variant="tertiary">
                {ACTION_LABELS[action.id]}
              </Button>
            }
            variant={action.tier === "irreversible" ? "danger" : "default"}
          />
        ))}
        <div className="guide-player__nav">
          <Button disabled={!canGoBack} onClick={goBack} variant="secondary">Voltar</Button>
          {canAdvance && (confirmationRequired && commit ? (
            <ConfirmSheet
              consequence={consequence}
              onConfirm={() => runCommit(commit, commitSummary(commit))}
              onOpenChange={(open) => setSheet(open ? "commit" : null)}
              open={sheet === "commit"}
              summary={commitSummary(commit)}
              theme={theme}
              title={slide.tier === "irreversible" ? "Esta ação é definitiva" : "Confirmar decisão"}
              trigger={primaryButton}
              variant={slide.tier === "irreversible" ? "danger" : "default"}
            />
          ) : primaryButton)}
        </div>
      </footer>
    </section>
  );
}
