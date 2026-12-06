"use client";

import type { ReactNode } from "react";
import { MotionConfig, motion, type HTMLMotionProps } from "framer-motion";

export const TACTILE_SPRING = {
  type: "spring",
  stiffness: 420,
  damping: 32,
  mass: 0.7,
} as const;

export const SMOOTH_SPRING = {
  type: "spring",
  stiffness: 320,
  damping: 28,
} as const;

export function MotionProvider({ children }: { readonly children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

export interface ScrollRevealProps extends HTMLMotionProps<"div"> {
  readonly children: ReactNode;
  readonly delay?: number;
}

export function ScrollReveal({
  children,
  delay = 0,
  className = "",
  ...rest
}: ScrollRevealProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{
        ...SMOOTH_SPRING,
        delay,
      }}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

export interface TactileCardProps extends HTMLMotionProps<"div"> {
  readonly children: ReactNode;
  readonly hoverLift?: boolean;
}

export function TactileCard({
  children,
  hoverLift = true,
  className = "",
  ...rest
}: TactileCardProps) {
  return (
    <motion.div
      whileHover={hoverLift ? { y: -2 } : undefined}
      whileTap={{ scale: 0.992 }}
      transition={TACTILE_SPRING}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
}
