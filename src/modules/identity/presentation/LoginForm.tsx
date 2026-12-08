"use client";

import Link from "next/link";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "framer-motion";
import type { CampusRole } from "@/shared/domain";
import {
  AlertBanner,
  ArrowRightIcon,
  AwardIcon,
  BuildingIcon,
  CRISP_SPRING,
  EyeIcon,
  EyeOffIcon,
  FolderCheckIcon,
  GraduationCapIcon,
  LockIcon,
  MailIcon,
  SlidersIcon,
  XIcon,
  extractSafeApiError,
} from "@/presentation";

export interface LoginFormProps {
  readonly nextPath?: string | null;
  readonly oauthError?: string | null;
  readonly initialRole?: CampusRole | null;
}

const GOOGLE_OAUTH_ENABLED =
  process.env.NEXT_PUBLIC_GOOGLE_OAUTH_ENABLED === "true";

const REMEMBER_EMAIL_STORAGE_KEY = "campus_plus_remembered_email";

const LOGIN_ROLE_TILES: readonly {
  readonly role: CampusRole;
  readonly shortLabel: string;
  readonly Icon: typeof GraduationCapIcon;
}[] = [
  { role: "Student", shortLabel: "Student", Icon: GraduationCapIcon },
  { role: "Faculty", shortLabel: "Faculty", Icon: FolderCheckIcon },
  { role: "HOD", shortLabel: "HOD", Icon: BuildingIcon },
  { role: "Director", shortLabel: "Director", Icon: AwardIcon },
  {
    role: "Institutional Management",
    shortLabel: "Management",
    Icon: SlidersIcon,
  },
];

export function LoginForm({
  nextPath,
  oauthError,
  initialRole,
}: LoginFormProps) {
  const prefersReducedMotion = useReducedMotion();
  const emailId = useId();
  const emailErrorId = useId();
  const passwordId = useId();
  const passwordErrorId = useId();
  const forgotEmailId = useId();
  const emailRef = useRef<HTMLInputElement | null>(null);
  const passwordRef = useRef<HTMLInputElement | null>(null);

  const [selectedRole, setSelectedRole] = useState<CampusRole>(
    initialRole ?? "Student"
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [roleGuidanceNotice, setRoleGuidanceNotice] = useState<string | null>(
    null
  );
  const [emailInvalid, setEmailInvalid] = useState(false);
  const [passwordInvalid, setPasswordInvalid] = useState(false);
  const [oauthAlertTriggered, setOauthAlertTriggered] = useState(
    oauthError === "google_oauth_unavailable"
  );
  const [dismissedOauthWarning, setDismissedOauthWarning] = useState(false);

  // Forgot password modal state
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotSubmitting, setForgotSubmitting] = useState(false);
  const [forgotError, setForgotError] = useState<string | null>(null);
  const [forgotSuccess, setForgotSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let active = true;
    const saved = window.localStorage.getItem(REMEMBER_EMAIL_STORAGE_KEY);
    if (saved && saved.trim().length > 0) {
      void Promise.resolve().then(() => {
        if (active) {
          setEmail((prev) => (prev ? prev : saved));
        }
      });
    }
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!forgotOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setForgotOpen(false);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [forgotOpen]);

  const oauthWarningMessage =
    !dismissedOauthWarning && oauthAlertTriggered
      ? "Institutional Google sign-in is not enabled in this environment. Please sign in with your institutional email and password."
      : null;

  const queryStatusNotice =
    !errorMessage && oauthError && oauthError !== "google_oauth_unavailable"
      ? oauthError === "pending_approval"
        ? "Your account is awaiting Institutional Management role approval."
        : oauthError === "suspended" || oauthError === "deactivated"
          ? "Your institutional account is suspended or deactivated. Contact Institutional Management."
          : "Authentication did not complete. Verify your credentials and try again."
      : null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setRoleGuidanceNotice(null);
    setEmailInvalid(false);
    setPasswordInvalid(false);

    if (!email.trim() || !password) {
      setEmailInvalid(!email.trim());
      setPasswordInvalid(!password);
      setErrorMessage(
        "Please enter both your institutional email and password."
      );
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
          selectedRole,
          rememberMe,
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

      if (typeof window !== "undefined") {
        if (rememberMe) {
          window.localStorage.setItem(
            REMEMBER_EMAIL_STORAGE_KEY,
            email.trim()
          );
        } else {
          window.localStorage.removeItem(REMEMBER_EMAIL_STORAGE_KEY);
        }
      }

      const typedPayload = payload as {
        redirectPath?: unknown;
        roleMismatchNotice?: unknown;
      };
      if (
        typeof typedPayload.roleMismatchNotice === "string" &&
        typedPayload.roleMismatchNotice.trim().length > 0
      ) {
        setRoleGuidanceNotice(typedPayload.roleMismatchNotice);
      }

      const target =
        typeof typedPayload.redirectPath === "string"
          ? typedPayload.redirectPath
          : "/";

      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(
            "campus_plus_session_sync",
            String(Date.now())
          );
        } catch {
          // Ignore storage restrictions cleanly
        }
      }

      if (typeof window !== "undefined" && target !== "/pending-approval") {
        try {
          window.sessionStorage.setItem("cp_just_logged_in", "1");
        } catch {
          // Ignore storage restrictions cleanly
        }
      }

      window.location.assign(target);
    } catch {
      setErrorMessage("Network error while signing in. Please try again.");
      setSubmitting(false);
    }
  }

  async function handleForgotSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setForgotError(null);
    setForgotSuccess(null);

    const candidate = forgotEmail.trim();
    if (!candidate || !candidate.includes("@")) {
      setForgotError("Please enter a valid institutional email address.");
      return;
    }

    setForgotSubmitting(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: candidate }),
      });
      const data = (await res.json().catch(() => null)) as {
        message?: string;
      } | null;
      if (!res.ok) {
        setForgotError(
          extractSafeApiError(
            data,
            "Unable to process password reset request. Verify your email format."
          )
        );
        return;
      }
      setForgotSuccess(
        data?.message ??
          "If an account with that email address exists, password reset instructions have been sent."
      );
    } catch {
      setForgotError("Network error while requesting password reset.");
    } finally {
      setForgotSubmitting(false);
    }
  }

  function handleGoogleClick() {
    if (GOOGLE_OAUTH_ENABLED) {
      const oauthHref = nextPath
        ? `/api/auth/oauth/google?next=${encodeURIComponent(nextPath)}`
        : "/api/auth/oauth/google";
      window.location.assign(oauthHref);
      return;
    }
    setErrorMessage(null);
    setDismissedOauthWarning(false);
    setOauthAlertTriggered(true);
  }

  return (
    <div className="space-y-5">
      {/* Role Selector Pills */}
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
          Select Your Role
        </p>
        <LayoutGroup id="login-role-selector">
          <div
            role="group"
            aria-label="Select institutional role"
            className="grid grid-cols-3 gap-1.5 sm:grid-cols-[1fr_1fr_1fr_1fr_1.38fr]"
          >
            {LOGIN_ROLE_TILES.map((tile) => {
              const Icon = tile.Icon;
              const active = selectedRole === tile.role;
              return (
                <button
                  key={tile.role}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedRole(tile.role)}
                  className={`relative flex flex-col items-center justify-center gap-1 overflow-hidden rounded-lg border px-1.5 py-2 text-center transition-colors active:scale-[0.98] ${
                    active
                      ? "border-[#0d4a5a] text-white shadow-sm"
                      : "border-slate-200/90 bg-white/95 text-slate-700 hover:border-slate-300 hover:bg-white"
                  }`}
                >
                  {active ? (
                    <motion.span
                      layoutId="login-role-pill"
                      transition={prefersReducedMotion ? { duration: 0 } : CRISP_SPRING}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-lg bg-[#0d4a5a]"
                    />
                  ) : null}
                  <Icon
                    className={`relative z-10 h-3.5 w-3.5 ${active ? "text-white" : "text-slate-500"}`}
                  />
                  <span className="relative z-10 whitespace-nowrap text-[10.5px] font-semibold leading-tight">
                    {tile.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </LayoutGroup>
      </div>

      {errorMessage ? (
        <AlertBanner
          variant="error"
          title="Unable to sign in"
          message={errorMessage}
          onDismiss={() => setErrorMessage(null)}
        />
      ) : queryStatusNotice ? (
        <AlertBanner
          variant="warning"
          title="Sign-in status"
          message={queryStatusNotice}
        />
      ) : roleGuidanceNotice ? (
        <AlertBanner
          variant="info"
          title="Authorized portal redirect"
          message={roleGuidanceNotice}
        />
      ) : oauthWarningMessage ? (
        <AlertBanner
          variant="warning"
          title="Google SSO unavailable"
          message={oauthWarningMessage}
          onDismiss={() => setDismissedOauthWarning(true)}
        />
      ) : null}

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="space-y-4"
        noValidate
      >
        <div>
          <label
            htmlFor={emailId}
            className="block text-sm font-semibold text-slate-800"
          >
            Email Address
          </label>
          <div className="relative mt-1.5">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400"
            >
              <MailIcon className="h-4 w-4" />
            </span>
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
              placeholder="you@rcpit.ac.in"
              disabled={submitting}
              className={`block h-11 w-full rounded-lg border bg-white/95 pl-10 pr-3.5 text-sm text-slate-900 shadow-2xs transition-all duration-150 placeholder:text-slate-400 focus:outline-none focus:ring-4 disabled:bg-slate-100 ${
                emailInvalid
                  ? "border-rose-400 focus:border-rose-600 focus:ring-rose-500/15"
                  : "border-slate-200 focus:border-[#0d4a5a] focus:ring-[#0d4a5a]/15"
              }`}
            />
          </div>
          {emailInvalid ? (
            <p
              id={emailErrorId}
              className="mt-1 text-xs font-medium text-rose-700"
            >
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
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400"
            >
              <LockIcon className="h-4 w-4" />
            </span>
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
              className={`block h-11 w-full rounded-lg border bg-white/95 pl-10 pr-11 text-sm text-slate-900 shadow-2xs transition-all duration-150 placeholder:text-slate-400 focus:outline-none focus:ring-4 disabled:bg-slate-100 ${
                passwordInvalid
                  ? "border-rose-400 focus:border-rose-600 focus:ring-rose-500/15"
                  : "border-slate-200 focus:border-[#0d4a5a] focus:ring-[#0d4a5a]/15"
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
            <p
              id={passwordErrorId}
              className="mt-1 text-xs font-medium text-rose-700"
            >
              Password is required.
            </p>
          ) : null}
        </div>

        {/* Remember Me & Forgot Password */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-700">
            <input
              type="checkbox"
              name="rememberMe"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              disabled={submitting}
              className="h-4 w-4 rounded border-slate-300 accent-[#0d4a5a] focus:ring-[#0d4a5a]"
            />
            <span>Remember me</span>
          </label>
          <button
            type="button"
            onClick={() => {
              setForgotEmail(email.trim());
              setForgotError(null);
              setForgotSuccess(null);
              setForgotOpen(true);
            }}
            className="font-semibold text-[#0d4a5a] hover:text-[#0f2d5c] hover:underline"
          >
            Forgot Password?
          </button>
        </div>

        <motion.button
          type="submit"
          disabled={submitting}
          whileHover={submitting || prefersReducedMotion ? undefined : { y: -1 }}
          whileTap={submitting || prefersReducedMotion ? undefined : { scale: 0.985 }}
          transition={{ type: "spring", stiffness: 420, damping: 32 }}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#0d4a5a] px-4 text-sm font-semibold text-white shadow-sm shadow-slate-900/15 transition-colors duration-150 hover:bg-[#093a47] hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? (
            <span
              aria-hidden="true"
              className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
            />
          ) : null}
          <span>{submitting ? "Signing in..." : "Sign In"}</span>
          {!submitting ? <ArrowRightIcon className="h-4 w-4" /> : null}
        </motion.button>
      </form>

      <div className="relative">
        <div className="absolute inset-0 flex items-center" aria-hidden="true">
          <div className="w-full border-t border-slate-300/70" />
        </div>
        <div className="relative flex justify-center text-xs lowercase tracking-wide">
          <span className="rounded-full bg-white/90 px-3 text-slate-500">or</span>
        </div>
      </div>

      <button
        type="button"
        onClick={handleGoogleClick}
        className="flex h-11 w-full items-center justify-center gap-2.5 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800 shadow-2xs transition-all duration-150 hover:border-slate-300 hover:bg-slate-50"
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
        <span>Sign in with Google</span>
      </button>

      {!GOOGLE_OAUTH_ENABLED ? (
        <p className="text-center text-[11px] text-slate-500">
          Google SSO is not enabled in this environment — sign in above with
          institutional email &amp; password.
        </p>
      ) : null}

      <p className="text-center text-sm text-slate-600">
        Don&apos;t have an account?{" "}
        <Link
          href={`/register?role=${encodeURIComponent(selectedRole)}`}
          className="font-semibold text-[#0d4a5a] hover:text-[#0f2d5c] hover:underline"
        >
          Create one
        </Link>
      </p>

      {/* Forgot Password Modal */}
      <AnimatePresence>
        {forgotOpen ? (
          <motion.div
            key="forgot-backdrop"
            initial={prefersReducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: 0.16 }}
            role="presentation"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
            onClick={(e) => {
              if (e.target === e.currentTarget) setForgotOpen(false);
            }}
          >
            <motion.div
              key="forgot-dialog"
              role="dialog"
              aria-modal="true"
              aria-label="Reset institutional password"
              initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.96, y: 6 }}
              transition={{ type: "spring", stiffness: 380, damping: 28 }}
              className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Reset Your Password
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Enter your institutional email to receive a password reset
                    link.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close password reset dialog"
                  onClick={() => setForgotOpen(false)}
                  className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                >
                  <XIcon className="h-4 w-4" />
                </button>
              </div>

              <form
                onSubmit={(e) => void handleForgotSubmit(e)}
                className="mt-4 space-y-4"
                noValidate
              >
                {forgotError ? (
                  <AlertBanner variant="error" message={forgotError} />
                ) : null}
                {forgotSuccess ? (
                  <AlertBanner
                    variant="success"
                    title="Reset request processed"
                    message={forgotSuccess}
                  />
                ) : null}

                <div>
                  <label
                    htmlFor={forgotEmailId}
                    className="block text-sm font-semibold text-slate-800"
                  >
                    Institutional Email Address
                  </label>
                  <input
                    id={forgotEmailId}
                    type="email"
                    required
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="you@institution.edu"
                    disabled={forgotSubmitting}
                    className="mt-1.5 block h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-4 focus:ring-blue-500/15"
                  />
                </div>

                <div className="flex flex-wrap justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={forgotSubmitting}
                    onClick={() => setForgotOpen(false)}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={forgotSubmitting}
                    className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    {forgotSubmitting ? "Sending..." : "Send Reset Link"}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
