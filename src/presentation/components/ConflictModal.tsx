"use client";

import { useEffect, useId, useRef } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertTriangleIcon } from "./Icons";

export interface ConflictModalProps {
  readonly open: boolean;
  readonly expectedVersion?: number;
  readonly busy?: boolean;
  readonly errorDetail?: string | null;
  readonly onCancel: () => void;
  readonly onReload: () => void;
}

/**
 * Optimistic concurrency (HTTP 409) recovery dialog.
 * Prompts the user to fetch the latest server version rather than overwriting newer state.
 */
export function ConflictModal({
  open,
  expectedVersion,
  busy = false,
  errorDetail,
  onCancel,
  onReload,
}: ConflictModalProps) {
  const titleId = useId();
  const descId = useId();
  const reloadBtnRef = useRef<HTMLButtonElement | null>(null);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    reloadBtnRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) {
        onCancel();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, busy, onCancel]);

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="conflict-modal-backdrop"
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0 }}
          transition={{ duration: 0.16 }}
          role="presentation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) {
              onCancel();
            }
          }}
        >
          <motion.div
            key="conflict-modal-surface"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={descId}
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.96, y: 6 }}
            transition={{ type: "spring", stiffness: 400, damping: 30 }}
            className="w-full max-w-md rounded-2xl border border-amber-200 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800"
              >
                <AlertTriangleIcon className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2
                  id={titleId}
                  className="font-display text-lg font-bold text-slate-900"
                >
                  Record Updated Elsewhere (Conflict)
                </h2>
                <p
                  id={descId}
                  className="mt-1.5 text-sm leading-relaxed text-slate-600"
                >
                  Another authorized reviewer or workflow process modified this
                  complaint while your view was open.
                </p>
              </div>
            </div>

            {expectedVersion !== undefined || errorDetail ? (
              <div className="mt-4 space-y-1.5 rounded-xl border border-amber-200/80 bg-amber-50/70 p-3 text-xs text-amber-950">
                {expectedVersion !== undefined ? (
                  <p className="font-mono">
                    Stale Form Version: <strong>v{expectedVersion}</strong>
                  </p>
                ) : null}
                {errorDetail ? <p>{errorDetail}</p> : null}
              </div>
            ) : null}

            <p className="mt-3 text-xs leading-relaxed text-slate-500">
              Reload the latest complaint snapshot to review updated status,
              notes, and assignee details before applying your action.
            </p>

            <div className="mt-6 flex flex-wrap justify-end gap-2.5 border-t border-slate-100 pt-4">
              <button
                type="button"
                disabled={busy}
                onClick={onCancel}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
              >
                Dismiss
              </button>
              <button
                ref={reloadBtnRef}
                type="button"
                disabled={busy}
                onClick={onReload}
                className="rounded-xl bg-indigo-900 px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-950 disabled:opacity-50"
              >
                {busy ? "Reloading..." : "Reload Latest Complaint"}
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
