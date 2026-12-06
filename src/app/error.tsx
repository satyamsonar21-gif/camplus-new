"use client";

import Link from "next/link";
import { useEffect } from "react";
import { AlertTriangleIcon } from "@/presentation";

export default function GlobalError({
  error,
  reset,
}: {
  readonly error: Error & { digest?: string };
  readonly reset: () => void;
}) {
  useEffect(() => {
    // Preserve silent console clean boundary unless unhandled unexpected crash
    if (error.digest) {
      // digest tracked by Next.js error boundary
    }
  }, [error]);

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="cp-institutional-backdrop flex min-h-screen items-center justify-center bg-[#f4f6fb] px-4 py-12"
    >
      <section className="cp-card-elevated w-full max-w-lg rounded-2xl border border-rose-200 bg-white p-8 text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-900">
          <AlertTriangleIcon className="h-3.5 w-3.5 text-rose-700" />
          <span>Campus Plus &middot; Request Interrupted</span>
        </span>

        <h1 className="font-display mt-4 text-2xl font-bold tracking-tight text-slate-900">
          Unable to Complete This Request
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          An unexpected application error interrupted rendering. Your institutional
          session and submitted complaint records remain safely persisted.
        </p>

        {error.digest ? (
          <p className="mt-3 inline-block rounded-lg border border-slate-200 bg-slate-50 px-3 py-1 font-mono text-xs text-slate-600">
            Reference Digest: {error.digest}
          </p>
        ) : null}

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3 border-t border-slate-100 pt-5">
          <button
            type="button"
            onClick={() => reset()}
            className="rounded-xl bg-indigo-900 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-950"
          >
            Try Again
          </button>
          <Link
            href="/login"
            className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50"
          >
            Sign In
          </Link>
          <Link
            href="/"
            className="rounded-xl px-4 py-2.5 text-sm font-semibold text-indigo-800 transition-colors hover:bg-indigo-50"
          >
            Campus Plus Home
          </Link>
        </div>
      </section>
    </main>
  );
}
