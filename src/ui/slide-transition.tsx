import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

export type SlideDirection = "forward" | "backward";

export interface SlideTransitionProps {
  slideKey: string;
  direction: SlideDirection;
  children: ReactNode;
  className?: string;
  disableAnimation?: boolean;
}

export function SlideTransition({
  children,
  className = "",
  direction,
  disableAnimation = false,
  slideKey,
}: SlideTransitionProps) {
  const prefersReducedMotion = useReducedMotion();
  const animationEnabled = !disableAnimation && !prefersReducedMotion;
  const enterX = direction === "forward" ? 24 : -24;
  const exitX = -enterX;

  return (
    <AnimatePresence initial={false} mode="wait">
      <motion.div
        animate={{ opacity: 1, x: 0 }}
        className={`slide-transition${className ? ` ${className}` : ""}`}
        data-direction={direction}
        data-motion-enabled={animationEnabled}
        exit={animationEnabled ? { opacity: 0, x: exitX } : undefined}
        initial={animationEnabled ? { opacity: 0, x: enterX } : false}
        key={slideKey}
        transition={{ duration: animationEnabled ? 0.2 : 0, ease: "easeOut" }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
