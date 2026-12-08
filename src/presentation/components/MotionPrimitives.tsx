"use client";

import type { ReactNode } from "react";
import {
  MotionConfig,
  motion,
  useReducedMotion,
  type HTMLMotionProps,
} from "framer-motion";
import {
  CRISP_SPRING,
  DURATIONS,
  EDITORIAL_EASE,
  MICRO_SPRING,
} from "../motion/tokens";

export const TACTILE_SPRING = MICRO_SPRING;
export const SMOOTH_SPRING = CRISP_SPRING;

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
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.992 }}
      whileInView={{ opacity: 1, scale: 1 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{
        duration: DURATIONS.route,
        ease: EDITORIAL_EASE,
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
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      whileHover={hoverLift && !prefersReducedMotion ? { y: -1 } : undefined}
      whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
      transition={{
        duration: DURATIONS.press,
        ease: EDITORIAL_EASE,
      }}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
}
