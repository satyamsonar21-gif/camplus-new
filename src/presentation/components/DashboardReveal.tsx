"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import { DURATIONS, EDITORIAL_EASE } from "../motion/tokens";
import { usePostLoginActive } from "./PostLoginReveal";

const DASHBOARD_CONTAINER_VARIANTS: Variants = {
  hidden: {},
  visible: (delayChildren: number) => ({
    transition: {
      delayChildren,
      staggerChildren: 0.045,
    },
  }),
};

const DASHBOARD_ITEM_VARIANTS: Variants = {
  hidden: { opacity: 0, scale: 0.992 },
  visible: {
    opacity: 1,
    scale: 1,
    transition: {
      duration: DURATIONS.ui,
      ease: EDITORIAL_EASE,
    },
  },
};

export interface DashboardRevealProps {
  readonly children: ReactNode;
  readonly className?: string;
}

/**
 * Stagger container for role overview sections. Coordinates with the 280ms
 * vertical portal shutter reveal after a fresh sign-in.
 */
export function DashboardReveal({
  children,
  className = "space-y-6",
}: DashboardRevealProps) {
  const prefersReducedMotion = useReducedMotion();
  const postLoginActive = usePostLoginActive();
  const delayChildren = postLoginActive ? 0.18 : 0;

  return (
    <motion.div
      variants={DASHBOARD_CONTAINER_VARIANTS}
      custom={delayChildren}
      initial={prefersReducedMotion ? false : "hidden"}
      animate="visible"
      className={className}
    >
      {children}
    </motion.div>
  );
}

export interface DashboardRevealItemProps {
  readonly children: ReactNode;
  readonly className?: string;
}

/**
 * Direct staggered section child within `DashboardReveal`.
 */
export function DashboardRevealItem({
  children,
  className,
}: DashboardRevealItemProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      variants={DASHBOARD_ITEM_VARIANTS}
      initial={prefersReducedMotion ? false : undefined}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export interface AnimatedProgressBarProps {
  readonly pct: number;
  readonly className: string;
  readonly index?: number;
}

/**
 * GPU-accelerated horizontal progress bar animating `scaleX: 0 -> 1` from left origin.
 */
export function AnimatedProgressBar({
  pct,
  className,
  index = 0,
}: AnimatedProgressBarProps) {
  const prefersReducedMotion = useReducedMotion();
  const postLoginDelay = usePostLoginActive() ? 0.18 : 0;
  const clamped = Math.max(0, Math.min(100, pct));

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { scaleX: 0 }}
      animate={{ scaleX: 1 }}
      transition={{
        duration: DURATIONS.draw,
        delay: postLoginDelay + 0.06 + Math.min(index, 8) * 0.03,
        ease: EDITORIAL_EASE,
      }}
      style={{ width: `${clamped}%`, transformOrigin: "left center" }}
      className={className}
    />
  );
}
