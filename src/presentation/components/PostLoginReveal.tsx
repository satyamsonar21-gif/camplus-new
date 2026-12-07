"use client";

import { useEffect, useSyncExternalStore } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { CampusRole } from "@/shared/domain";
import { getRoleDisplayName } from "../formatting";
import { getRoleTheme } from "../theme/role-theme";
import { ShieldCheckIcon } from "./Icons";

const POST_LOGIN_KEY = "cp_just_logged_in";

let revealActive = false;
const listeners = new Set<() => void>();

function emitRevealChange(): void {
  for (const listener of listeners) {
    listener();
  }
}

function subscribeReveal(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function prefersReducedMotionClient(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function hasFreshLoginFlag(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (window.sessionStorage.getItem(POST_LOGIN_KEY) === "1") {
      return true;
    }
  } catch {
    // Ignore storage access restrictions
  }
  return document.cookie
    .split(";")
    .some((part) => part.trim().startsWith(`${POST_LOGIN_KEY}=1`));
}

function clearFreshLoginFlags(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(POST_LOGIN_KEY);
  } catch {
    // Ignore storage access restrictions
  }
  document.cookie = `${POST_LOGIN_KEY}=; Path=/; Max-Age=0; SameSite=Lax`;
}

function getRevealSnapshot(): boolean {
  if (prefersReducedMotionClient()) return false;
  return revealActive || hasFreshLoginFlag();
}

/**
 * Synchronous helper for imperative mount effects (e.g. KPI count-up) so
 * delay is read once on mount without re-running when the reveal ends.
 */
export function isPostLoginRevealActive(): boolean {
  return getRevealSnapshot();
}

function getRevealServerSnapshot(): boolean {
  return false;
}

/**
 * Resets any active post-login reveal state and clears one-time flags (e.g. on sign-out).
 */
export function resetPostLoginReveal(): void {
  clearFreshLoginFlags();
  if (revealActive) {
    revealActive = false;
    emitRevealChange();
  }
}

/**
 * Returns true while a fresh post-login circular iris choreography is active,
 * allowing dashboards, KPIs, and charts to synchronize a 0.38s reveal delay.
 */
export function usePostLoginActive(): boolean {
  return useSyncExternalStore(
    subscribeReveal,
    getRevealSnapshot,
    getRevealServerSnapshot
  );
}

export interface PostLoginRevealProps {
  readonly role: CampusRole;
}

/**
 * Full-viewport role-themed circular iris overlay rendered once immediately
 * after sign-in (`sessionStorage` or OAuth cookie `cp_just_logged_in=1`).
 */
export function PostLoginReveal({ role }: PostLoginRevealProps) {
  const prefersReducedMotion = useReducedMotion();
  const active = usePostLoginActive();
  const theme = getRoleTheme(role);

  useEffect(() => {
    if (hasFreshLoginFlag()) {
      const reduced = prefersReducedMotionClient();
      clearFreshLoginFlags();
      if (!reduced && !revealActive) {
        revealActive = true;
        emitRevealChange();
      }
    }

    if (!revealActive) return;

    const safetyTimer = window.setTimeout(() => {
      if (revealActive) {
        revealActive = false;
        emitRevealChange();
      }
    }, 1300);

    return () => {
      window.clearTimeout(safetyTimer);
    };
  }, []);

  if (prefersReducedMotion) {
    return null;
  }

  return (
    <AnimatePresence>
      {active ? (
        <motion.div
          key={`post-login-iris-${role}`}
          aria-hidden="true"
          style={{ backgroundColor: theme.sidebarBgHex }}
          initial={{ clipPath: "circle(150% at 44px 36px)", opacity: 1 }}
          animate={{
            clipPath: [
              "circle(150% at 44px 36px)",
              "circle(150% at 44px 36px)",
              "circle(0% at 44px 36px)",
            ],
            opacity: [1, 1, 0.96],
          }}
          exit={{ opacity: 0, transition: { duration: 0.08 } }}
          transition={{
            duration: 0.98,
            times: [0, 0.43, 1],
            ease: [0.22, 1, 0.36, 1],
          }}
          onAnimationComplete={() => {
            if (revealActive) {
              revealActive = false;
              emitRevealChange();
            }
          }}
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center overflow-hidden"
        >
          {/* Soft radial ambient glow behind centered portal crest */}
          <div
            aria-hidden="true"
            style={{
              background: `radial-gradient(circle, ${theme.activeShadowHex} 0%, transparent 65%)`,
            }}
            className="pointer-events-none absolute h-80 w-80 rounded-full blur-2xl"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{
              opacity: [0, 1, 1, 0],
              scale: [0.92, 1, 1, 0.96],
            }}
            transition={{
              duration: 0.98,
              times: [0, 0.24, 0.43, 0.72],
              ease: [0.22, 1, 0.36, 1],
            }}
            className="relative flex flex-col items-center gap-3 text-center text-white"
          >
            <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-slate-900 shadow-lg">
              <ShieldCheckIcon className="h-7 w-7" />
            </span>
            <div>
              <p className="font-display text-lg font-bold tracking-tight text-white">
                Campus Plus
              </p>
              <p className="mt-0.5 text-xs font-medium tracking-wide text-white/75">
                Campus Plus &middot; {getRoleDisplayName(role)}
              </p>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
