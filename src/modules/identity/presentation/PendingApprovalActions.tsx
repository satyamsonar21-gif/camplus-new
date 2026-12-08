"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertBanner, extractSafeApiError, resetPostLoginReveal } from "@/presentation";

export function PendingApprovalActions() {
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSignOut() {
    setBusy(true);
    setErrorMessage(null);
    try {
      const res = await fetch("/api/auth/signout", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
      });
      if (!res.ok) {
        const payload = await res.json().catch(() => null);
        throw new Error(extractSafeApiError(payload, "Sign-out failed."));
      }
      resetPostLoginReveal();
      try {
        window.sessionStorage.removeItem("cp_just_logged_in");
        window.localStorage.setItem(
          "campus_plus_session_sync",
          String(Date.now())
        );
      } catch {
        // Ignore storage restrictions cleanly
      }
      // Intentional hard reload clears Next.js App Router RSC cache after session sign-out.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/");
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Unable to complete sign-out."
      );
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {errorMessage ? (
        <AlertBanner
          variant="error"
          message={errorMessage}
          onDismiss={() => setErrorMessage(null)}
        />
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleSignOut()}
          className="rounded-xl bg-indigo-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-950 disabled:opacity-50"
        >
          {busy ? "Signing out..." : "Sign out"}
        </button>
        <Link
          href="/login"
          className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
        >
          Back to sign in
        </Link>
      </div>
    </div>
  );
}
