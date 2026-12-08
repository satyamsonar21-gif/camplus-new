"use client";

import Link from "next/link";
import { useEffect, useId, useState, type FormEvent } from "react";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "framer-motion";
import type { CampusRole } from "@/shared/domain";
import { evaluatePasswordStrength } from "../domain";
import {
  AlertBanner,
  ArrowRightIcon,
  AwardIcon,
  BuildingIcon,
  CRISP_SPRING,
  CheckCircleIcon,
  CheckIcon,
  EyeIcon,
  EyeOffIcon,
  FolderCheckIcon,
  GraduationCapIcon,
  LockIcon,
  ShieldCheckIcon,
  SlidersIcon,
  extractSafeApiError,
} from "@/presentation";

export interface PublicDepartmentItem {
  readonly id: string;
  readonly code: string;
  readonly name: string;
}

export interface RegisterFormProps {
  readonly initialRole?: CampusRole | null;
  readonly initialDepartments?: readonly PublicDepartmentItem[];
}

const ROLE_OPTIONS: readonly {
  readonly role: CampusRole;
  readonly title: string;
  readonly description: string;
  readonly Icon: typeof GraduationCapIcon;
}[] = [
  {
    role: "Student",
    title: "Student",
    description: "Submit & track campus complaints",
    Icon: GraduationCapIcon,
  },
  {
    role: "Faculty",
    title: "Faculty",
    description: "Investigate & resolve assigned cases",
    Icon: FolderCheckIcon,
  },
  {
    role: "HOD",
    title: "HOD",
    description: "Review, assign & manage department queues",
    Icon: BuildingIcon,
  },
  {
    role: "Director",
    title: "Director",
    description: "Oversee escalations & final closures",
    Icon: AwardIcon,
  },
  {
    role: "Institutional Management",
    title: "Management",
    description: "Policies, roles & analytics",
    Icon: SlidersIcon,
  },
];

const ACADEMIC_YEARS = [
  "First Year",
  "Second Year",
  "Third Year",
  "Final Year",
  "Postgraduate",
] as const;

interface SuccessState {
  readonly status: "active" | "pending_approval";
  readonly roleStatus: string;
  readonly message: string;
}

export function RegisterForm({
  initialRole,
  initialDepartments = [],
}: RegisterFormProps) {
  const prefersReducedMotion = useReducedMotion();

  const fullNameId = useId();
  const codeId = useId();
  const emailId = useId();
  const deptId = useId();
  const programId = useId();
  const yearId = useId();
  const passwordId = useId();
  const confirmId = useId();
  const termsId = useId();

  const [requestedRole, setRequestedRole] = useState<CampusRole>(
    initialRole ?? "Student"
  );
  const [departments, setDepartments] =
    useState<readonly PublicDepartmentItem[]>(initialDepartments);
  const [loadingDepartments, setLoadingDepartments] = useState(
    initialDepartments.length === 0
  );

  const [fullName, setFullName] = useState("");
  const [institutionalCode, setInstitutionalCode] = useState("");
  const [email, setEmail] = useState("");
  const [departmentId, setDepartmentId] = useState(
    initialDepartments[0]?.id ?? ""
  );
  const [courseProgram, setCourseProgram] = useState("");
  const [academicYear, setAcademicYear] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successModal, setSuccessModal] = useState<SuccessState | null>(null);

  useEffect(() => {
    let active = true;
    async function loadDepartments() {
      try {
        const res = await fetch("/api/public/departments");
        if (!res.ok) return;
        const data = (await res.json().catch(() => null)) as {
          departments?: PublicDepartmentItem[];
        } | null;
        if (!active || !data?.departments) return;
        setDepartments(data.departments);
        setDepartmentId((prev) =>
          prev || data.departments?.[0]?.id || ""
        );
      } catch {
        // Ignore network transient failure when SSR departments are already loaded
      } finally {
        if (active) setLoadingDepartments(false);
      }
    }
    void loadDepartments();
    return () => {
      active = false;
    };
  }, []);

  const isStudent = requestedRole === "Student";
  const isInstitutionWideRole =
    requestedRole === "Director" ||
    requestedRole === "Institutional Management";
  const selectedRoleOption =
    ROLE_OPTIONS.find((r) => r.role === requestedRole) ?? ROLE_OPTIONS[0]!;
  const strength = evaluatePasswordStrength(password);
  const passwordsEntered = password.length > 0 || confirmPassword.length > 0;
  const passwordsMatch =
    password.length > 0 && confirmPassword.length > 0 && password === confirmPassword;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (fullName.trim().length < 2) {
      setErrorMessage("Please enter your full name (at least 2 characters).");
      return;
    }
    if (institutionalCode.trim().length < 2) {
      setErrorMessage(
        isStudent
          ? "Please enter your Student ID / Enrollment No."
          : "Please enter your Faculty / Employee ID."
      );
      return;
    }
    if (!email.trim() || !email.includes("@")) {
      setErrorMessage("Please enter a valid institutional email address.");
      return;
    }
    if (!isInstitutionWideRole && !departmentId) {
      setErrorMessage("Please select your institutional department.");
      return;
    }
    if (!strength.meetsPolicy) {
      setErrorMessage(
        strength.reason ??
          "Password must be at least 8 characters and include letters and numbers."
      );
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage("Passwords do not match. Please verify both password fields.");
      return;
    }
    if (!acceptedTerms) {
      setErrorMessage(
        "Please accept the Terms of Service and Privacy Policy to continue."
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestedRole,
          fullName: fullName.trim(),
          institutionalCode: institutionalCode.trim(),
          email: email.trim().toLowerCase(),
          departmentId: isInstitutionWideRole ? null : departmentId,
          courseProgram: courseProgram.trim() || null,
          academicYear: academicYear.trim() || null,
          password,
          acceptedTerms: true,
        }),
      });

      const payload = (await res.json().catch(() => null)) as
        | {
            status?: "active" | "pending_approval";
            roleStatus?: string;
            message?: string;
            error?: { message?: string };
          }
        | null;

      if (!res.ok || !payload || !payload.status) {
        setErrorMessage(
          extractSafeApiError(
            payload,
            "Unable to complete registration. Please check your details and try again."
          )
        );
        return;
      }

      setSuccessModal({
        status: payload.status,
        roleStatus: payload.roleStatus ?? "",
        message:
          payload.message ??
          "Your Campus Plus account request has been created successfully.",
      });
    } catch {
      setErrorMessage(
        "Network error while creating your account. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Step 1 — Role Selection Cards */}
      <section aria-label="Step 1: Select Your Role">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="inline-flex items-center rounded-full bg-[#0f2d5c]/10 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#0f2d5c]">
              Step 1
            </span>
            <h2 className="mt-1.5 text-base font-bold text-[#0f2d5c]">
              Select Your Role
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            Staff &amp; authority roles require verification
          </p>
        </div>

        <LayoutGroup id="register-role-selector">
          <div
            role="group"
            aria-label="Select Your Institutional Role"
            className="grid grid-cols-2 gap-2.5 sm:grid-cols-5"
          >
            {ROLE_OPTIONS.map((opt) => {
              const Icon = opt.Icon;
              const selected = requestedRole === opt.role;
              return (
                <button
                  key={opt.role}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setRequestedRole(opt.role)}
                  className={`relative flex flex-col items-start overflow-hidden rounded-xl border p-3 text-left transition-colors active:scale-[0.98] ${
                    selected
                      ? "border-[#0f2d5c] ring-2 ring-[#0f2d5c]/15"
                      : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70"
                  }`}
                >
                  {selected ? (
                    <motion.span
                      layoutId="register-role-card-highlight"
                      transition={prefersReducedMotion ? { duration: 0 } : CRISP_SPRING}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-xl bg-slate-50"
                    />
                  ) : null}
                  <div className="relative z-10 flex w-full items-center justify-between gap-1.5">
                    <span
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ${
                        selected
                          ? "bg-[#0f2d5c] text-white shadow-xs"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    {selected ? (
                      <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#0f2d5c] text-white">
                        <CheckIcon className="h-2.5 w-2.5" />
                      </span>
                    ) : null}
                  </div>
                  <span className="relative z-10 mt-2.5 text-xs font-bold text-[#0f2d5c]">
                    {opt.title}
                  </span>
                  <span className="relative z-10 mt-0.5 text-[11px] leading-snug text-slate-500">
                    {opt.description}
                  </span>
                </button>
              );
            })}
          </div>
        </LayoutGroup>
      </section>

      {/* Step 2 — Account Details Section */}
      <section
        aria-label="Step 2: Fill in Your Details"
        className="border-t border-slate-200/80 pt-6"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center rounded-full bg-[#0f2d5c]/10 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#0f2d5c]">
              Step 2
            </span>
            <h2 className="mt-1.5 text-base font-bold text-[#0f2d5c]">
              Fill in Your Details
            </h2>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-[#0f2d5c]">
            <span>Selected Role:</span>
            <strong>{selectedRoleOption.title}</strong>
          </span>
        </div>

        {/* Controlled onboarding & zero self-elevation transparency banner */}
        {!isStudent ? (
          <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs leading-relaxed text-amber-950">
            <strong>Verification Required ({selectedRoleOption.title}):</strong>{" "}
            Campus staff and authority roles are never self-granted upon signup.
            Unless your email matches an institutional pre-approval roster, your
            account will be placed in{" "}
            <span className="font-semibold">Pending Approval</span> for{" "}
            Institutional Management verification.
          </div>
        ) : (
          <div className="mb-5 rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-xs leading-relaxed text-slate-700">
            <strong>Student Onboarding:</strong> Registrations using an active
            institutional email domain activate automatically; all other domains
            enter verification review before portal access opens.
          </div>
        )}

        {errorMessage ? (
          <div className="mb-5">
            <AlertBanner
              variant="error"
              title="Registration issue"
              message={errorMessage}
              onDismiss={() => setErrorMessage(null)}
            />
          </div>
        ) : null}

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="space-y-5"
          noValidate
        >
          <div className="grid gap-4 sm:grid-cols-2">
            {/* Full Name */}
            <div>
              <label
                htmlFor={fullNameId}
                className="block text-sm font-semibold text-slate-800"
              >
                Full Name <span className="text-rose-600">*</span>
              </label>
              <input
                id={fullNameId}
                name="fullName"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g., Ananya Deshmukh"
                disabled={submitting}
                className="mt-1.5 block h-11 w-full rounded-lg border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0f2d5c] focus:outline-none focus:ring-4 focus:ring-[#0f2d5c]/15"
              />
            </div>

            {/* Institutional Code */}
            <div>
              <label
                htmlFor={codeId}
                className="block text-sm font-semibold text-slate-800"
              >
                {isStudent
                  ? "Student ID / Enrollment No."
                  : "Faculty / Employee ID"}{" "}
                <span className="text-rose-600">*</span>
              </label>
              <input
                id={codeId}
                name="institutionalCode"
                type="text"
                required
                value={institutionalCode}
                onChange={(e) => setInstitutionalCode(e.target.value)}
                placeholder={isStudent ? "e.g., RCPIT2026CS042" : "e.g., EMP-COMP-108"}
                disabled={submitting}
                className="mt-1.5 block h-11 w-full rounded-lg border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0f2d5c] focus:outline-none focus:ring-4 focus:ring-[#0f2d5c]/15"
              />
            </div>

            {/* Institutional Email */}
            <div>
              <label
                htmlFor={emailId}
                className="block text-sm font-semibold text-slate-800"
              >
                Institutional Email <span className="text-rose-600">*</span>
              </label>
              <div className="relative mt-1.5">
                <input
                  id={emailId}
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@rcpit.ac.in"
                  disabled={submitting}
                  className="block h-11 w-full rounded-lg border border-slate-200 bg-white pl-3.5 pr-24 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0f2d5c] focus:outline-none focus:ring-4 focus:ring-[#0f2d5c]/15"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 right-2 flex items-center"
                >
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                    @rcpit.ac.in
                  </span>
                </span>
              </div>
            </div>

            {/* Department */}
            <div>
              <label
                htmlFor={deptId}
                className="block text-sm font-semibold text-slate-800"
              >
                Department{" "}
                {isInstitutionWideRole ? (
                  <span className="text-xs font-normal text-slate-500">
                    (Institution-wide)
                  </span>
                ) : (
                  <span className="text-rose-600">*</span>
                )}
              </label>
              <select
                id={deptId}
                name="departmentId"
                required={!isInstitutionWideRole}
                value={isInstitutionWideRole ? "" : departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                disabled={submitting || loadingDepartments || isInstitutionWideRole}
                className="mt-1.5 block h-11 w-full rounded-lg border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:border-[#0f2d5c] focus:outline-none focus:ring-4 focus:ring-[#0f2d5c]/15 disabled:bg-slate-100"
              >
                {isInstitutionWideRole ? (
                  <option value="">
                    Institution-wide authority (no single department)
                  </option>
                ) : departments.length === 0 ? (
                  <option value="">
                    {loadingDepartments
                      ? "Loading departments..."
                      : "No active departments available"}
                  </option>
                ) : (
                  departments.map((dept) => (
                    <option key={dept.id} value={dept.id}>
                      {dept.name} ({dept.code})
                    </option>
                  ))
                )}
              </select>
            </div>

            {/* Course / Program or Staff Designation */}
            <div>
              <label
                htmlFor={programId}
                className="block text-sm font-semibold text-slate-800"
              >
                {isStudent ? "Course / Program" : "Designation / Role Note"}
              </label>
              <input
                id={programId}
                name="courseProgram"
                type="text"
                value={courseProgram}
                onChange={(e) => setCourseProgram(e.target.value)}
                placeholder={
                  isStudent
                    ? "e.g., B.Tech Computer Engineering"
                    : "e.g., Assistant Professor (Optional)"
                }
                disabled={submitting}
                className="mt-1.5 block h-11 w-full rounded-lg border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0f2d5c] focus:outline-none focus:ring-4 focus:ring-[#0f2d5c]/15"
              />
            </div>

            {/* Academic Year */}
            <div>
              <label
                htmlFor={yearId}
                className="block text-sm font-semibold text-slate-800"
              >
                {isStudent ? "Academic Year" : "Unit / Tenure (Optional)"}
              </label>
              {isStudent ? (
                <select
                  id={yearId}
                  name="academicYear"
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  disabled={submitting}
                  className="mt-1.5 block h-11 w-full rounded-lg border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:border-[#0f2d5c] focus:outline-none focus:ring-4 focus:ring-[#0f2d5c]/15"
                >
                  <option value="">Select year (optional)</option>
                  {ACADEMIC_YEARS.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id={yearId}
                  name="academicYear"
                  type="text"
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  placeholder="e.g., Academic Block A"
                  disabled={submitting}
                  className="mt-1.5 block h-11 w-full rounded-lg border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0f2d5c] focus:outline-none focus:ring-4 focus:ring-[#0f2d5c]/15"
                />
              )}
            </div>

            {/* Password + Strength Meter */}
            <div>
              <label
                htmlFor={passwordId}
                className="block text-sm font-semibold text-slate-800"
              >
                Password <span className="text-rose-600">*</span>
              </label>
              <div className="relative mt-1.5">
                <input
                  id={passwordId}
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  disabled={submitting}
                  className="block h-11 w-full rounded-lg border border-slate-200 bg-white pl-3.5 pr-11 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0f2d5c] focus:outline-none focus:ring-4 focus:ring-[#0f2d5c]/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  disabled={submitting}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-0 flex items-center justify-center rounded-r-lg px-3 text-slate-500 hover:text-slate-800"
                >
                  {showPassword ? (
                    <EyeOffIcon className="h-4 w-4" />
                  ) : (
                    <EyeIcon className="h-4 w-4" />
                  )}
                </button>
              </div>

              {/* Live 4-Segment Password Strength Meter */}
              <div className="mt-2 space-y-1">
                <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
                  {[1, 2, 3, 4].map((seg) => {
                    const filled = password.length > 0 && strength.score >= seg;
                    const barColor =
                      strength.score === 4
                        ? "bg-emerald-500"
                        : strength.score === 3
                          ? "bg-[#0f2d5c]"
                          : strength.score === 2
                            ? "bg-amber-500"
                            : "bg-rose-500";
                    return (
                      <span
                        key={seg}
                        className={`h-1.5 rounded-full transition-colors ${
                          filled ? barColor : "bg-slate-200"
                        }`}
                      />
                    );
                  })}
                </div>
                <p className="text-[11px] font-medium text-slate-600">
                  Password strength:{" "}
                  <span
                    className={`font-semibold ${
                      password.length === 0
                        ? "text-slate-500"
                        : strength.score >= 3
                          ? "text-emerald-700"
                          : strength.score === 2
                            ? "text-amber-700"
                            : "text-rose-700"
                    }`}
                  >
                    {password.length === 0 ? "Not set" : strength.label}
                  </span>
                </p>
              </div>
            </div>

            {/* Confirm Password */}
            <div>
              <label
                htmlFor={confirmId}
                className="block text-sm font-semibold text-slate-800"
              >
                Confirm Password <span className="text-rose-600">*</span>
              </label>
              <div className="relative mt-1.5">
                <input
                  id={confirmId}
                  name="confirmPassword"
                  type={showConfirm ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  disabled={submitting}
                  className="block h-11 w-full rounded-lg border border-slate-200 bg-white pl-3.5 pr-11 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0f2d5c] focus:outline-none focus:ring-4 focus:ring-[#0f2d5c]/15"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((prev) => !prev)}
                  disabled={submitting}
                  aria-label={
                    showConfirm
                      ? "Hide confirm password"
                      : "Show confirm password"
                  }
                  aria-pressed={showConfirm}
                  className="absolute inset-y-0 right-0 flex items-center justify-center rounded-r-lg px-3 text-slate-500 hover:text-slate-800"
                >
                  {showConfirm ? (
                    <EyeOffIcon className="h-4 w-4" />
                  ) : (
                    <EyeIcon className="h-4 w-4" />
                  )}
                </button>
              </div>
              {passwordsEntered && confirmPassword.length > 0 ? (
                <p
                  className={`mt-2 text-[11px] font-semibold ${
                    passwordsMatch ? "text-emerald-700" : "text-rose-700"
                  }`}
                >
                  {passwordsMatch
                    ? "Passwords match"
                    : "Passwords do not match"}
                </p>
              ) : null}
            </div>
          </div>

          {/* Terms Agreement */}
          <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs text-slate-700">
            <input
              id={termsId}
              name="acceptedTerms"
              type="checkbox"
              checked={acceptedTerms}
              onChange={(e) => setAcceptedTerms(e.target.checked)}
              disabled={submitting}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-[#0f2d5c] focus:ring-[#0f2d5c]"
            />
            <label htmlFor={termsId} className="leading-relaxed">
              I agree to the{" "}
              <Link
                href="/terms"
                className="font-semibold text-[#0f2d5c] hover:underline"
              >
                Terms of Service
              </Link>{" "}
              and{" "}
              <Link
                href="/privacy"
                className="font-semibold text-[#0f2d5c] hover:underline"
              >
                Privacy Policy
              </Link>
              .
            </label>
          </div>

          <motion.button
            type="submit"
            disabled={submitting}
            whileHover={submitting || prefersReducedMotion ? undefined : { y: -1 }}
            whileTap={submitting || prefersReducedMotion ? undefined : { scale: 0.99 }}
            transition={{ type: "spring", stiffness: 420, damping: 32 }}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#0f2d5c] px-6 text-sm font-semibold text-white shadow-sm shadow-slate-900/15 transition-colors hover:bg-[#173d7a] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? (
              <span
                aria-hidden="true"
                className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
              />
            ) : null}
            <span>{submitting ? "Creating Account..." : "Create Account"}</span>
            {!submitting ? <ArrowRightIcon className="h-4 w-4" /> : null}
          </motion.button>
        </form>
      </section>

      {/* Bottom Trust Strip */}
      <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-100 pt-5 text-xs text-slate-600 sm:flex-row">
        <div className="flex flex-wrap items-center justify-center gap-4 font-medium">
          <span className="inline-flex items-center gap-1.5 text-slate-700">
            <LockIcon className="h-3.5 w-3.5 text-[#0f2d5c]" />
            Encrypted Data
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-700">
            <ShieldCheckIcon className="h-3.5 w-3.5 text-emerald-600" />
            Verified Access
          </span>
        </div>

        <p className="text-slate-600">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-semibold text-[#0f2d5c] hover:underline"
          >
            Back to Login
          </Link>
        </p>
      </div>

      {/* Registration Success Modal */}
      <AnimatePresence>
        {successModal ? (
          <motion.div
            key="register-success-backdrop"
            initial={prefersReducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: 0.16 }}
            role="presentation"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          >
            <motion.div
              key="register-success-dialog"
              role="dialog"
              aria-modal="true"
              aria-label="Account Created Successfully!"
              initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.95, y: 8 }}
              transition={{ type: "spring", stiffness: 380, damping: 28 }}
              className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-2xl"
            >
              <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
                <CheckCircleIcon className="h-8 w-8" />
              </div>

              <h2 className="font-display mt-4 text-xl font-extrabold text-slate-900">
                Account Created Successfully!
              </h2>

              <div className="mt-3 flex justify-center">
                <span
                  className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${
                    successModal.status === "active"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-amber-200 bg-amber-50 text-amber-900"
                  }`}
                >
                  {successModal.status === "active"
                    ? "Active Account — Ready to Sign In"
                    : "Pending Admin Verification"}
                </span>
              </div>

              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                {successModal.message}
              </p>

              <div className="mt-6">
                <Link
                  href={`/login?role=${encodeURIComponent(requestedRole)}`}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700"
                >
                  <span>Continue to Login</span>
                  <ArrowRightIcon className="h-4 w-4" />
                </Link>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
