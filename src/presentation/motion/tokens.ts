/**
 * Centralized "Editorial & Dossier" motion physics tokens for Campus Plus.
 * Prohibits generic fade-up timing and bouncy/rubbery springs in favor of
 * architectural easing and damped zero-overshoot springs.
 */

export const EDITORIAL_EASE: readonly [number, number, number, number] = [0.22, 1, 0.36, 1];

export const EDITORIAL_EASE_CSS = "cubic-bezier(0.22, 1, 0.36, 1)";

export const CRISP_SPRING = {
  type: "spring",
  stiffness: 420,
  damping: 34,
  mass: 0.8,
} as const;

export const MICRO_SPRING = {
  type: "spring",
  stiffness: 480,
  damping: 38,
  mass: 0.7,
} as const;

export const DURATIONS = {
  /** Tactile press feedback (120ms) */
  press: 0.12,
  /** UI state changes, reveals, toggles (220ms) */
  ui: 0.22,
  /** Seal settle & badge snap (180ms) */
  seal: 0.18,
  /** View transitions & role portal handoff (280ms) */
  handoff: 0.28,
  /** Route & layout transitions (320ms) */
  route: 0.32,
  /** Editorial path-draw progression (420ms) */
  draw: 0.42,
} as const;
