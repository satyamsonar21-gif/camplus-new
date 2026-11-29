"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { AlertBanner, extractSafeApiError } from "@/presentation";

export interface LoginFormProps {
  readonly nextPath?: string | null;
}

export function LoginForm({ nextPath }: LoginFormProps) {
  const router = useRouter();
  const emailId = useId();
  const passwordId = useId();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!email.trim() || !password) {
      setErrorMessage("Please enter both your institutional email and password.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          password,
          next: nextPath ?? null,
        }),
      });

      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload) {
        setErrorMessage(
          extractSafeApiError(
            payload,
            "Sign-in failed. Verify your institutional credentials and try again."
          )
        );
        setSubmitting(false);
        return;
      }

      const target =
        typeof (payload as { redirectPath?: unknown }).redirectPath === "string"
          ? (payload as { redirectPath: string }).redirectPath
          : "/";

      router.replace(target);
      router.refresh();
    } catch {
      setErrorMessage("Network error while signing in. Please try again.");
      setSubmitting(false);
    }
  }

  const oauthHref = nextPath
    ? `/api/auth/oauth/google?next=${encodeURIComponent(nextPath)}`
    : "/api/auth/oauth/google";

  return (
    <div className="space-y-6">
      {errorMessage ? (
        <AlertBanner
          variant="error"
          title="Unable to sign in"
          message={errorMessage}
          onDismiss={() => setErrorMessage(null)}
        />
      ) : null}

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
        <div>
          <label
            htmlFor={emailId}
            className="block text-sm font-medium text-slate-800"
          >
            Institutional Email
          </label>
          <input
            id={emailId}
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@campus.edu"
            disabled={submitting}
            className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-2xs placeholder:text-slate-400 focus:border-sky-600 focus:outline-none disabled:bg-slate-100"
          />
        </div>

        <div>
          <label
            htmlFor={passwordId}
            className="block text-sm font-medium text-slate-800"
          >
            Password
          </label>
          <input
            id={passwordId}
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={submitting}
            className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-2xs focus:border-sky-600 focus:outline-none disabled:bg-slate-100"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-sky-700 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-sky-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? "Signing in..." : "Sign in with Email"}
        </button>
      </form>

      <div className="relative">
        <div className="absolute inset-0 flex items-center" aria-hidden="true">
          <div className="w-full border-t border-slate-200" />
        </div>
        <div className="relative flex justify-center text-xs uppercase tracking-wide">
          <span className="bg-white px-3 text-slate-500">Or continue with</span>
        </div>
      </div>

      <a
        href={oauthHref}
        className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-2xs transition-colors hover:bg-slate-50"
      >
        <span>Continue with Institutional Google Account</span>
      </a>

      <p className="text-center text-xs text-slate-500">
        Access to Student, Faculty, HOD, Director, and Institutional Management
        portals is provisioned server-side.{" "}
        <Link href="/" className="font-medium text-sky-700 hover:underline">
          Return home
        </Link>
      </p>
    </div>
  );
}
