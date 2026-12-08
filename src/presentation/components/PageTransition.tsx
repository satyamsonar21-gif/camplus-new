"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { DURATIONS, EDITORIAL_EASE } from "../motion/tokens";

export interface PageTransitionProps {
  readonly children: ReactNode;
  readonly className?: string;
}

export function PageTransition({
  children,
  className = "",
}: PageTransitionProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0.92, scale: 0.995 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{
        duration: DURATIONS.ui,
        ease: EDITORIAL_EASE,
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export interface RouteProgressBarProps {
  readonly active?: boolean;
  readonly label?: string;
}

export function RouteProgressBar({
  active = true,
  label = "Loading page",
}: RouteProgressBarProps) {
  if (!active) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden bg-indigo-100/80"
    >
      <span className="sr-only">{label}</span>
      <div className="cp-route-bar h-full w-1/2 bg-gradient-to-r from-indigo-700 via-sky-500 to-teal-500" />
    </div>
  );
}

export function PortalLoadingSkeleton() {
  return (
    <div className="space-y-6 cp-fade-in" aria-busy="true" aria-live="polite">
      <RouteProgressBar active label="Loading institutional workspace..." />

      <div className="space-y-2">
        <div className="cp-shimmer h-7 w-64 rounded-lg" />
        <div className="cp-shimmer h-4 w-96 max-w-full rounded-md" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={`kpi-skeleton-${idx}`}
            className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs"
          >
            <div className="cp-shimmer h-3 w-24 rounded" />
            <div className="cp-shimmer mt-3 h-7 w-16 rounded-md" />
            <div className="cp-shimmer mt-2 h-3 w-28 rounded" />
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div className="space-y-3">
          <div className="cp-shimmer h-5 w-44 rounded" />
          {Array.from({ length: 5 }).map((_, idx) => (
            <div
              key={`row-skeleton-${idx}`}
              className="flex items-center justify-between gap-4 border-t border-slate-100 pt-3"
            >
              <div className="cp-shimmer h-4 w-1/3 rounded" />
              <div className="cp-shimmer h-4 w-1/4 rounded" />
              <div className="cp-shimmer h-5 w-20 rounded-full" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
