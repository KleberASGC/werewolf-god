import * as Dialog from "@radix-ui/react-dialog";
import { useId, useState, type HTMLAttributes, type ReactElement, type ReactNode } from "react";
import { Button } from "./primitives";
import type { ThemeName } from "./theme-color";

export interface ConfirmSheetProps {
  trigger: ReactElement;
  title: string;
  summary: string;
  consequence: string;
  onConfirm: () => void;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "default" | "danger";
  theme?: ThemeName;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function ConfirmSheet({
  cancelLabel = "Alterar",
  confirmLabel = "Confirmar",
  consequence,
  onConfirm,
  onOpenChange,
  open,
  summary,
  theme = "dusk",
  title,
  trigger,
  variant = "default",
}: ConfirmSheetProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const confirmButtonId = useId();
  const isOpen = open ?? uncontrolledOpen;

  function changeOpen(nextOpen: boolean) {
    if (open === undefined) setUncontrolledOpen(nextOpen);
    onOpenChange?.(nextOpen);
  }

  function confirm() {
    onConfirm();
    changeOpen(false);
  }

  return (
    <Dialog.Root onOpenChange={changeOpen} open={isOpen}>
      <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      <Dialog.Portal>
        <div className="ui-dialog-portal" data-theme={theme}>
          <Dialog.Overlay className="ui-dialog-overlay" />
          <Dialog.Content
            className="ui-confirm-sheet"
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                event.preventDefault();
                confirm();
              }
            }}
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              document.getElementById(confirmButtonId)?.focus();
            }}
          >
            <Dialog.Title className="ui-confirm-sheet__title">{title}</Dialog.Title>
            <Dialog.Description className="ui-confirm-sheet__summary">
              {summary}
            </Dialog.Description>
            <p className="ui-confirm-sheet__consequence">{consequence}</p>
            <div className="ui-confirm-sheet__actions">
              <Button onClick={() => changeOpen(false)} variant="secondary">
                {cancelLabel}
              </Button>
              <Button
                id={confirmButtonId}
                onClick={confirm}
                variant={variant === "danger" ? "danger" : "primary"}
              >
                {confirmLabel}
              </Button>
            </div>
          </Dialog.Content>
        </div>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export type AckStripTone = "info" | "success" | "warning";

export interface AckStripProps extends HTMLAttributes<HTMLDivElement> {
  tone?: AckStripTone;
  children: ReactNode;
}

export function AckStrip({
  children,
  className = "",
  role = "status",
  tone = "info",
  ...props
}: AckStripProps) {
  return (
    <div
      {...props}
      aria-live={props["aria-live"] ?? "polite"}
      className={`ui-ack-strip ui-ack-strip--${tone}${className ? ` ${className}` : ""}`}
      role={role}
    >
      {children}
    </div>
  );
}

export interface ScriptCardProps extends HTMLAttributes<HTMLElement> {
  title: string;
  eyebrow?: string;
  children: ReactNode;
}

export function ScriptCard({
  children,
  className = "",
  eyebrow,
  title,
  ...props
}: ScriptCardProps) {
  const titleId = useId();

  return (
    <article
      {...props}
      aria-labelledby={titleId}
      className={`ui-script-card${className ? ` ${className}` : ""}`}
    >
      <header className="ui-script-card__header">
        {eyebrow && <p className="ui-script-card__eyebrow">{eyebrow}</p>}
        <h3 className="ui-script-card__title" id={titleId}>{title}</h3>
      </header>
      <div className="ui-script-card__body">{children}</div>
    </article>
  );
}

export interface SecretCardProps extends HTMLAttributes<HTMLElement> {
  title: string;
  children: ReactNode;
}

export function SecretCard({
  children,
  className = "",
  title,
  ...props
}: SecretCardProps) {
  const titleId = useId();

  return (
    <article
      {...props}
      aria-labelledby={titleId}
      className={`ui-secret-card${className ? ` ${className}` : ""}`}
    >
      <header className="ui-secret-card__header">
        <p className="ui-secret-card__eyebrow">Informação secreta</p>
        <h3 className="ui-secret-card__title" id={titleId}>{title}</h3>
      </header>
      <div className="ui-secret-card__body">{children}</div>
    </article>
  );
}
