"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import {
  AlertBanner,
  EyeIcon,
  EyeOffIcon,
  LockIcon,
  extractSafeApiError,
} from "@/presentation";

export interface LoginFormProps {
  readonly nextPath?: string | null;
  readonly oauthError?: string | null;
}

const GOOGLE_OAUTH_ENABLED =
  process.env.NEXT_PUBLIC_GOOGLE_OAUTH_ENABLED === "true";

export function LoginForm({ nextPath, oauthError }: LoginFormProps) {
  const router = useRouter();
  const emailId = useId();
  const emailErrorId = useId();
  const passwordId = useId();
  const passwordErrorId = useId();
  const emailRef = useRef<HTMLInputElement | null>(null);
  const passwordRef = useRef<HTMLInputElement | null>(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [emailInvalid, setEmailInvalid] = useState(false);
  const [passwordInvalid, setPasswordInvalid] = useState(false);
  const [dismissedOauthWarning, setDismissedOauthWarning] = useState(false);

  const oauthWarningMessage =
    !dismissedOauthWarning && oauthError === "google_oauth_unavailable"
      ? "Institutional Google sign-in is not enabled in this environment. Please sign in with your institutional email and password."
      : null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setEmailInvalid(false);
    setPasswordInvalid(false);

    if (!email.trim() || !password) {
      setEmailInvalid(!email.trim());
      setPasswordInvalid(!password);
      setErrorMessage("Please enter both your institutional email and password.");
      if (!email.trim()) {
        emailRef.current?.focus();
      } else {
        passwordRef.current?.focus();
      }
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
      ) : oauthWarningMessage ? (
        <AlertBanner
          variant="warning"
          title="Google SSO unavailable"
          message={oauthWarningMessage}
          onDismiss={() => setDismissedOauthWarning(true)}
        />
      ) : null}

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
        <div>
          <label
            htmlFor={emailId}
            className="block text-sm font-semibold text-slate-800"
          >
            Institutional Email
          </label>
          <input
            ref={emailRef}
            id={emailId}
            name="email"
            type="email"
            autoComplete="email"
            required
            aria-invalid={emailInvalid}
            aria-describedby={emailInvalid ? emailErrorId : undefined}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (emailInvalid) setEmailInvalid(false);
            }}
            placeholder="name@campus.edu"
            disabled={submitting}
            className={`mt-1.5 block h-11 w-full rounded-xl border bg-white px-3.5 text-sm text-slate-900 shadow-2xs transition-all duration-150 placeholder:text-slate-400 focus:outline-none focus:ring-4 disabled:bg-slate-100 ${
              emailInvalid
                ? "border-rose-400 focus:border-rose-600 focus:ring-rose-500/15"
                : "border-slate-300 focus:border-indigo-700 focus:ring-indigo-500/15"
            }`}
          />
          {emailInvalid ? (
            <p id={emailErrorId} className="mt-1 text-xs font-medium text-rose-700">
              Institutional email is required.
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor={passwordId}
            className="block text-sm font-semibold text-slate-800"
          >
            Password
          </label>
          <div className="relative mt-1.5">
            <input
              ref={passwordRef}
              id={passwordId}
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              aria-invalid={passwordInvalid}
              aria-describedby={passwordInvalid ? passwordErrorId : undefined}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (passwordInvalid) setPasswordInvalid(false);
              }}
              placeholder="Enter your password"
              disabled={submitting}
              className={`block h-11 w-full rounded-xl border bg-white pl-3.5 pr-11 text-sm text-slate-900 shadow-2xs transition-all duration-150 placeholder:text-slate-400 focus:outline-none focus:ring-4 disabled:bg-slate-100 ${
                passwordInvalid
                  ? "border-rose-400 focus:border-rose-600 focus:ring-rose-500/15"
                  : "border-slate-300 focus:border-indigo-700 focus:ring-indigo-500/15"
              }`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              disabled={submitting}
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              className="absolute inset-y-0 right-0 flex items-center justify-center rounded-r-xl px-3 text-slate-500 transition-colors hover:text-slate-800 focus:outline-none disabled:opacity-50"
            >
              {showPassword ? (
                <EyeOffIcon className="h-4 w-4" />
              ) : (
                <EyeIcon className="h-4 w-4" />
              )}
            </button>
          </div>
          {passwordInvalid ? (
            <p id={passwordErrorId} className="mt-1 text-xs font-medium text-rose-700">
              Password is required.
            </p>
          ) : null}
        </div>

        <motion.button
          type="submit"
          disabled={submitting}
          whileHover={submitting ? undefined : { y: -1 }}
          whileTap={submitting ? undefined : { scale: 0.985 }}
          transition={{ type: "spring", stiffness: 420, damping: 32 }}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-indigo-900 px-4 text-sm font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-indigo-950 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? (
            <span
              aria-hidden="true"
              className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
            />
          ) : null}
          <span>{submitting ? "Signing in..." : "Sign in with Email"}</span>
        </motion.button>
      </form>

      <div className="relative">
        <div className="absolute inset-0 flex items-center" aria-hidden="true">
          <div className="w-full border-t border-slate-200" />
        </div>
        <div className="relative flex justify-center text-xs uppercase tracking-wide">
          <span className="bg-white px-3 text-slate-500">
            Institutional SSO
          </span>
        </div>
      </div>

      {GOOGLE_OAUTH_ENABLED ? (
        <a
          href={oauthHref}
          className="flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 shadow-2xs transition-all duration-150 hover:border-indigo-300 hover:bg-indigo-50/40"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-4 w-4 shrink-0"
          >
            <path
              fill="#4285F4"
              d="M21.8 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.5c-.2 1.2-.9 2.3-2 3v2.5h3.2c1.9-1.7 3.1-4.3 3.1-7.3z"
            />
            <path
              fill="#34A853"
              d="M12 22c2.7 0 5-.9 6.7-2.4l-3.2-2.5c-.9.6-2.1 1-3.5 1-2.7 0-5-1.8-5.8-4.3H2.9v2.6C4.6 19.8 8 22 12 22z"
            />
            <path
              fill="#FBBC05"
              d="M6.2 13.8c-.2-.6-.3-1.2-.3-1.8s.1-1.2.3-1.8V7.6H2.9C2.3 8.9 2 10.4 2 12s.3 3.1.9 4.4l3.3-2.6z"
            />
            <path
              fill="#EA4335"
              d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.9-2.9C17 2.9 14.7 2 12 2 8 2 4.6 4.2 2.9 7.6l3.3 2.6C7 7.7 9.3 5.9 12 5.9z"
            />
          </svg>
          <span>Continue with Institutional Google Account</span>
        </a>
      ) : (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600"
        >
          <LockIcon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
          <div>
            <p className="font-semibold text-slate-800">
              Google SSO is not enabled in this environment
            </p>
            <p className="mt-0.5 leading-relaxed text-slate-600">
              Sign in above with your institutional email and password.
            </p>
          </div>
          {passwordInvalid ? (
            <p id={passwordErrorId} className="mt-1 text-xs font-medium text-rose-700">
              Password is required.
            </p>
          ) : null}
        </div>
      )}

      <p className="text-center text-xs text-slate-500">
        Access to Student, Faculty, HOD, Director, and Institutional Management
        portals is provisioned server-side.{" "}
        <Link href="/" className="font-medium text-indigo-800 hover:underline">
          Home
        </Link>
      </p>
    </div>
  );
}
