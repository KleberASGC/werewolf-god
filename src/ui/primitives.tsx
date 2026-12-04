import { useId, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from "react";
import type { ThemeName } from "./theme-color";

export type ButtonVariant = "primary" | "secondary" | "tertiary" | "danger";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  loading?: boolean;
  disabledReason?: string;
}

export function Button({
  children,
  className = "",
  disabled,
  disabledReason,
  loading = false,
  type = "button",
  variant = "primary",
  ...props
}: ButtonProps) {
  const reasonId = useId();
  const isDisabled = disabled || loading;
  const showReason = isDisabled && Boolean(disabledReason);
  const describedBy = [
    props["aria-describedby"],
    showReason ? reasonId : undefined,
  ].filter(Boolean).join(" ") || undefined;

  return (
    <span className="ui-button-wrapper">
      <button
        {...props}
        aria-busy={loading || undefined}
        aria-describedby={describedBy}
        className={`ui-button ui-button--${variant}${className ? ` ${className}` : ""}`}
        disabled={isDisabled}
        type={type}
      >
        {loading ? "Salvando…" : children}
      </button>
      {showReason && (
        <span className="ui-disabled-reason" id={reasonId}>
          {disabledReason}
        </span>
      )}
    </span>
  );
}

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  "aria-label": string;
  disabledReason?: string;
}

export function IconButton({
  children,
  className = "",
  type = "button",
  ...props
}: IconButtonProps) {
  return (
    <Button
      {...props}
      className={`ui-icon-button${className ? ` ${className}` : ""}`}
      type={type}
      variant="tertiary"
    >
      {children}
    </Button>
  );
}

export type ChipTone = "neutral" | "info" | "success" | "warning" | "danger";

export function Chip({
  children,
  className = "",
  tone = "neutral",
  ...props
}: HTMLAttributes<HTMLSpanElement> & { tone?: ChipTone }) {
  return (
    <span
      {...props}
      className={`ui-chip ui-chip--${tone}${className ? ` ${className}` : ""}`}
    >
      {children}
    </span>
  );
}

export function Card({
  children,
  className = "",
  ...props
}: HTMLAttributes<HTMLElement>) {
  return (
    <article
      {...props}
      className={`ui-card${className ? ` ${className}` : ""}`}
    >
      {children}
    </article>
  );
}

export interface ScreenProps extends HTMLAttributes<HTMLElement> {
  title: string;
  eyebrow?: string;
  description?: string;
  theme?: ThemeName;
  children: ReactNode;
}

export function Screen({
  children,
  className = "",
  description,
  eyebrow,
  theme = "dusk",
  title,
  ...props
}: ScreenProps) {
  const titleId = useId();

  return (
    <section
      {...props}
      aria-labelledby={titleId}
      className={`ui-screen${className ? ` ${className}` : ""}`}
      data-theme={theme}
    >
      <div className="ui-screen__content">
        <header className="ui-screen__header">
          {eyebrow && <p className="ui-screen__eyebrow">{eyebrow}</p>}
          <h2 id={titleId}>{title}</h2>
          {description && <p className="ui-screen__description">{description}</p>}
        </header>
        {children}
      </div>
    </section>
  );
}
