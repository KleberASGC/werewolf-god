import type { HTMLAttributes } from "react";

export interface ProgressRailProps extends Omit<HTMLAttributes<HTMLElement>, "children" | "onSelect"> {
  label: string;
  steps: readonly string[];
  currentIndex: number;
  onSelect: (index: number) => void;
}

function getCurrentIndex(index: number, length: number) {
  return Math.max(0, Math.min(Math.trunc(index), length - 1));
}

export function ProgressRail({
  className = "",
  currentIndex,
  label,
  onSelect,
  steps,
  ...props
}: ProgressRailProps) {
  const activeIndex = getCurrentIndex(currentIndex, steps.length);

  return (
    <nav
      {...props}
      aria-label={label}
      className={`ui-progress-rail${className ? ` ${className}` : ""}`}
    >
      <ol className="ui-progress-rail__steps">
        {steps.map((step, index) => {
          const state = index < activeIndex ? "past" : index === activeIndex ? "current" : "future";
          const accessibleLabel = `${step} — ${
            state === "past" ? "concluído" : state === "current" ? "atual" : "bloqueado"
          }`;

          return (
            <li
              className={`ui-progress-rail__step ui-progress-rail__step--${state}`}
              key={`${index}-${step}`}
            >
              {state === "past" ? (
                <button
                  aria-label={accessibleLabel}
                  className="ui-progress-rail__button"
                  onClick={() => onSelect(index)}
                  type="button"
                >
                  <span aria-hidden="true" className="ui-progress-rail__segment" />
                  <span className="ui-progress-rail__label">{step}</span>
                </button>
              ) : (
                <span
                  aria-current={state === "current" ? "step" : undefined}
                  aria-disabled={state === "future" ? true : undefined}
                  aria-label={accessibleLabel}
                  className="ui-progress-rail__item"
                >
                  <span aria-hidden="true" className="ui-progress-rail__segment" />
                  <span className="ui-progress-rail__label">{step}</span>
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export interface PhaseStepperProps extends Omit<HTMLAttributes<HTMLElement>, "children"> {
  label?: string;
  steps: readonly string[];
  currentIndex: number;
}

export function PhaseStepper({
  className = "",
  currentIndex,
  label = "Progresso da partida",
  steps,
  ...props
}: PhaseStepperProps) {
  const activeIndex = getCurrentIndex(currentIndex, steps.length);

  return (
    <nav
      {...props}
      aria-label={label}
      className={`ui-phase-stepper${className ? ` ${className}` : ""}`}
    >
      <ol className="ui-phase-stepper__steps">
        {steps.map((step, index) => {
          const state = index < activeIndex ? "past" : index === activeIndex ? "current" : "future";

          return (
            <li
              aria-current={state === "current" ? "step" : undefined}
              className={`ui-phase-stepper__step ui-phase-stepper__step--${state}`}
              key={`${index}-${step}`}
            >
              <span aria-hidden="true" className="ui-phase-stepper__marker">
                {index + 1}
              </span>
              <span>{step}</span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export interface TimerRingProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  remainingMs: number;
  totalMs: number;
}

const TIMER_CIRCUMFERENCE = 2 * Math.PI * 42;

function formatTime(milliseconds: number) {
  const seconds = Math.ceil(Math.max(0, milliseconds) / 1000);
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

export function TimerRing({
  className = "",
  remainingMs,
  totalMs,
  ...props
}: TimerRingProps) {
  const progress = totalMs > 0
    ? Math.max(0, Math.min(1, remainingMs / totalMs))
    : 0;
  const isExpired = remainingMs <= 0;
  const timeLabel = formatTime(remainingMs);

  return (
    <div
      {...props}
      aria-label={`Tempo restante: ${timeLabel}`}
      aria-live="off"
      className={`ui-timer-ring${isExpired ? " ui-timer-ring--expired" : ""}${className ? ` ${className}` : ""}`}
      role="timer"
    >
      <svg aria-hidden="true" className="ui-timer-ring__graphic" viewBox="0 0 100 100">
        <circle className="ui-timer-ring__track" cx="50" cy="50" r="42" />
        <circle
          className="ui-timer-ring__progress"
          cx="50"
          cy="50"
          r="42"
          strokeDasharray={TIMER_CIRCUMFERENCE}
          strokeDashoffset={TIMER_CIRCUMFERENCE * (1 - progress)}
        />
      </svg>
      <span aria-hidden="true" className="ui-timer-ring__time">{timeLabel}</span>
    </div>
  );
}
