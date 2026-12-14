import { useEffect, useRef } from "react";
import { applyThemeColor, type ThemeName } from "../ui/theme-color";

/** Mantém a tela acesa durante a partida; sem suporte ou com recusa, nada acontece. */
export function useWakeLock(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let sentinel: WakeLockSentinel | undefined;

    async function acquire() {
      try {
        const next = await navigator.wakeLock?.request("screen");
        if (!next) return;
        if (cancelled) {
          void next.release().catch(() => undefined);
          return;
        }
        sentinel = next;
      } catch {
        // Recusa (bateria baixa, aba oculta) ou falta de suporte: o guia segue sem o recurso.
      }
    }

    function reacquireWhenVisible() {
      if (document.visibilityState === "visible" && (!sentinel || sentinel.released)) {
        void acquire();
      }
    }

    void acquire();
    document.addEventListener("visibilitychange", reacquireWhenVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", reacquireWhenVisible);
      void sentinel?.release().catch(() => undefined);
    };
  }, [enabled]);
}

interface GuideHistoryState {
  wmGuide?: boolean;
}

/**
 * Intercepta o botão Voltar do sistema: uma entrada sentinela fica no histórico
 * e cada `popstate` nela é reposto e entregue a `onBackPress`, sem sair do app.
 * Navegações por hash (links do app) mudam o endereço e não são interceptadas.
 */
export function useBackNavigationGuard(onBackPress: () => void): void {
  const handlerRef = useRef(onBackPress);
  handlerRef.current = onBackPress;

  useEffect(() => {
    const guideHash = window.location.hash;
    const state = window.history.state as GuideHistoryState | null;
    if (!state?.wmGuide) window.history.pushState({ wmGuide: true }, "");

    function handlePopState(event: PopStateEvent) {
      const popped = event.state as GuideHistoryState | null;
      if (window.location.hash !== guideHash || popped?.wmGuide) return;
      window.history.pushState({ wmGuide: true }, "");
      handlerRef.current();
    }

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);
}

export interface GuideKeyHandlers {
  next: () => void;
  back: () => void;
  /** Teclas de navegação ficam inativas, por exemplo, enquanto um sheet está aberto. */
  disabled: boolean;
}

const INTERACTIVE_SELECTOR =
  'button, a[href], input, textarea, select, [role="radio"], [role="checkbox"], [role="dialog"], [contenteditable="true"]';

function isInteractiveTarget(target: EventTarget | null): boolean {
  const element = target as Element | null;
  return typeof element?.closest === "function" && element.closest(INTERACTIVE_SELECTOR) !== null;
}

/** `→`/`Enter` avançam e `←` volta, exceto sobre controles que já usam essas teclas. */
export function useGuideKeyboard(handlers: GuideKeyHandlers): void {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const { back, disabled, next } = handlersRef.current;
      if (disabled || event.defaultPrevented || event.isComposing) return;
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (isInteractiveTarget(event.target)) return;

      if (event.key === "ArrowRight" || event.key === "Enter") {
        event.preventDefault();
        next();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        back();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);
}

/** Aplica o `theme-color` da fase e restaura o valor anterior ao sair. */
export function useThemeColor(theme: ThemeName): void {
  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const previous = meta?.content;
    applyThemeColor(theme);
    return () => {
      if (meta && previous !== undefined) meta.content = previous;
    };
  }, [theme]);
}
