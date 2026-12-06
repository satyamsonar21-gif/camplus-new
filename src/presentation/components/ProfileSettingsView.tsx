"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import type { CampusRole } from "@/shared/domain";
import {
  formatUtcToLocal,
  getRoleDisplayName,
  getRoleHomePath,
} from "../formatting";
import { getRoleTheme } from "../theme/role-theme";
import { AlertBanner, extractSafeApiError } from "./AlertBanner";
import {
  ArrowRightIcon,
  LockIcon,
  MailIcon,
  ShieldCheckIcon,
} from "./Icons";
import { useToast } from "./ToastProvider";

export interface ProfilePreferenceChannelView {
  readonly eventType:
    | "status_changed"
    | "assigned"
    | "clarification_requested"
    | "escalated"
    | "resolved";
  readonly label: string;
  readonly inAppEnabled: boolean;
  readonly emailEnabled: boolean;
}

export interface ProfileSettingsInitialData {
  readonly userId: string;
  readonly email: string;
  readonly fullName: string;
  readonly institutionalCode: string | null;
  readonly departmentName: string | null;
  readonly departmentCode: string | null;
  readonly courseProgram: string | null;
  readonly academicYear: string | null;
  readonly role: CampusRole;
  readonly activeRoles: readonly CampusRole[];
  readonly accountStatus: string;
  readonly createdAt: string;
  readonly notificationPreferences: {
    readonly inAppEnabled: boolean;
    readonly emailEnabled: boolean;
    readonly channels: readonly ProfilePreferenceChannelView[];
  };
}

export interface ProfileSettingsViewProps {
  readonly mode: "profile" | "settings";
  readonly initialProfile: ProfileSettingsInitialData;
}

export function ProfileSettingsView({
  mode,
  initialProfile,
}: ProfileSettingsViewProps) {
  const { pushToast } = useToast();
  const theme = getRoleTheme(initialProfile.role);
  const homeHref = getRoleHomePath(initialProfile.role);

  const [fullName, setFullName] = useState(initialProfile.fullName);
  const [courseProgram, setCourseProgram] = useState(
    initialProfile.courseProgram ?? ""
  );
  const [academicYear, setAcademicYear] = useState(
    initialProfile.academicYear ?? ""
  );
  const [channels, setChannels] = useState<
    readonly ProfilePreferenceChannelView[]
  >(initialProfile.notificationPreferences.channels);

  const [saving, setSaving] = useState(false);
  const [resetSending, setResetSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const initials =
    fullName
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "CP";

  async function handleSaveProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          courseProgram: courseProgram.trim() || null,
          academicYear: academicYear.trim() || null,
        }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(
          extractSafeApiError(payload, "Failed to update profile details.")
        );
      }
      setSuccessMessage("Profile information updated successfully.");
      pushToast({
        variant: "success",
        title: "Profile saved",
        description: "Your personal details have been updated.",
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Unable to update profile."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSavePreferences(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          notificationPreferences: {
            channels: channels.map((c) => ({
              eventType: c.eventType,
              inAppEnabled: c.inAppEnabled,
              emailEnabled: c.emailEnabled,
            })),
          },
        }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(
          extractSafeApiError(
            payload,
            "Failed to save notification preferences."
          )
        );
      }
      setSuccessMessage("Notification preferences saved.");
      pushToast({
        variant: "success",
        title: "Preferences updated",
        description: "Notification delivery settings saved to your account.",
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Unable to save settings."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleRequestPasswordReset() {
    setResetSending(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: initialProfile.email }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(
          extractSafeApiError(payload, "Unable to initiate password reset.")
        );
      }
      setSuccessMessage(
        "Password reset instructions have been sent to your verified email address."
      );
      pushToast({
        variant: "info",
        title: "Reset email requested",
        description: `Checked delivery for ${initialProfile.email}`,
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Unable to request password reset."
      );
    } finally {
      setResetSending(false);
    }
  }

  function toggleChannel(
    eventType: ProfilePreferenceChannelView["eventType"],
    key: "inAppEnabled" | "emailEnabled"
  ) {
    setChannels((prev) =>
      prev.map((item) =>
        item.eventType === eventType
          ? { ...item, [key]: !item[key] }
          : item
      )
    );
  }

  const departmentText = initialProfile.departmentName
    ? `${initialProfile.departmentName}${
        initialProfile.departmentCode ? ` (${initialProfile.departmentCode})` : ""
      }`
    : "Institutional Scope (Cross-Department)";

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            {mode === "profile" ? "My Profile" : "Account & Notification Settings"}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {mode === "profile"
              ? "Review your verified institutional identity and update safe personal display fields."
              : "Manage notification channels and security recovery for your Campus Plus account."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`${homeHref}/${mode === "profile" ? "settings" : "profile"}`}
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            {mode === "profile" ? "Notification Settings" : "Back to Profile"}
          </Link>
          <Link
            href={homeHref}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold shadow-xs transition-colors ${theme.primaryButtonClass}`}
          >
            <span>Return to Dashboard</span>
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {errorMessage ? (
        <AlertBanner
          variant="error"
          message={errorMessage}
          onDismiss={() => setErrorMessage(null)}
        />
      ) : null}
      {successMessage ? (
        <AlertBanner
          variant="success"
          message={successMessage}
          onDismiss={() => setSuccessMessage(null)}
        />
      ) : null}

      {mode === "profile" ? (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Identity Summary Card */}
          <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs lg:col-span-5">
            <div className="flex items-center gap-4 border-b border-slate-100 pb-5">
              <span
                aria-hidden="true"
                className={`inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl font-display text-lg font-bold tracking-wider ${theme.avatarClass}`}
              >
                {initials}
              </span>
              <div className="min-w-0">
                <h2 className="font-display truncate text-lg font-bold text-slate-900">
                  {fullName || initialProfile.fullName}
                </h2>
                <p className="truncate text-xs text-slate-500">
                  {initialProfile.email}
                </p>
                <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-900">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                  <span className="capitalize">
                    {initialProfile.accountStatus.replace(/_/g, " ")}
                  </span>
                </span>
              </div>
            </div>

            <dl className="mt-5 space-y-3.5 text-sm">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Assigned Portal Role
                </dt>
                <dd className="mt-1 font-semibold text-slate-900">
                  {getRoleDisplayName(initialProfile.role)} ({initialProfile.role})
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Institutional ID / Code
                </dt>
                <dd className="mt-1 font-mono text-xs font-semibold text-slate-800">
                  {initialProfile.institutionalCode ?? "Not assigned"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Department Affiliation
                </dt>
                <dd className="mt-1 font-medium text-slate-900">
                  {departmentText}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Account Provisioned
                </dt>
                <dd className="mt-1 text-xs text-slate-600">
                  {formatUtcToLocal(initialProfile.createdAt)}
                </dd>
              </div>
            </dl>

            <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
              <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                <LockIcon className="h-3.5 w-3.5 text-slate-600" />
                <span>Protected Governance Fields</span>
              </div>
              <p className="mt-1 leading-relaxed">
                Email, institutional ID, department assignment, and portal role
                are locked under PostgreSQL Row-Level Security and can only be
                updated by Institutional Management.
              </p>
            </div>
          </section>

          {/* Editable Safe Personal Fields */}
          <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs lg:col-span-7">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-4">
              <ShieldCheckIcon className="h-4 w-4 text-slate-700" />
              <h2 className="font-display text-base font-bold text-slate-900">
                Personal Display Information
              </h2>
            </div>

            <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="profile-fullname-input"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
                >
                  Full Name
                </label>
                <input
                  id="profile-fullname-input"
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="profile-course-input"
                    className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
                  >
                    Course / Program / Specialization
                  </label>
                  <input
                    id="profile-course-input"
                    type="text"
                    maxLength={120}
                    value={courseProgram}
                    onChange={(e) => setCourseProgram(e.target.value)}
                    placeholder="e.g. B.Tech Computer Engineering"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <div>
                  <label
                    htmlFor="profile-year-input"
                    className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
                  >
                    Academic Year / Designation
                  </label>
                  <input
                    id="profile-year-input"
                    type="text"
                    maxLength={60}
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    placeholder={
                      initialProfile.role === "Student"
                        ? "e.g. Third Year (TY)"
                        : "e.g. Assistant Professor"
                    }
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Verified Email (Read-Only)
                  </label>
                  <input
                    type="email"
                    readOnly
                    disabled
                    value={initialProfile.email}
                    className="mt-1.5 w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-sm text-slate-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Department (Read-Only)
                  </label>
                  <input
                    type="text"
                    readOnly
                    disabled
                    value={departmentText}
                    className="mt-1.5 w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-sm text-slate-500"
                  />
                </div>
              </div>

              <div className="flex justify-end border-t border-slate-100 pt-4">
                <button
                  type="submit"
                  disabled={saving}
                  className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold shadow-xs transition-colors disabled:opacity-50 ${theme.primaryButtonClass}`}
                >
                  {saving ? "Saving..." : "Save Profile Changes"}
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Notification Preferences */}
          <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs lg:col-span-7">
            <h2 className="font-display text-base font-bold text-slate-900">
              Notification Delivery Preferences
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Choose which complaint lifecycle alerts appear in-app and in your
              institutional email inbox.
            </p>

            <form onSubmit={handleSavePreferences} className="mt-5 space-y-4">
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {channels.map((ch) => (
                  <div
                    key={ch.eventType}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900">
                        {ch.label}
                      </p>
                      <p className="text-xs text-slate-500">
                        Event code: {ch.eventType}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-4 text-xs font-semibold text-slate-700">
                      <label className="inline-flex cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={ch.inAppEnabled}
                          onChange={() =>
                            toggleChannel(ch.eventType, "inAppEnabled")
                          }
                          className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                        />
                        <span>In-App</span>
                      </label>
                      <label className="inline-flex cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={ch.emailEnabled}
                          onChange={() =>
                            toggleChannel(ch.eventType, "emailEnabled")
                          }
                          className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                        />
                        <span>Email</span>
                      </label>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold shadow-xs transition-colors disabled:opacity-50 ${theme.primaryButtonClass}`}
                >
                  {saving ? "Saving..." : "Save Notification Preferences"}
                </button>
              </div>
            </form>
          </section>

          {/* Security & Password Reset */}
          <section className="min-w-0 space-y-4 overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs lg:col-span-5">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <MailIcon className="h-4 w-4 text-slate-700" />
              <h2 className="font-display text-base font-bold text-slate-900">
                Password &amp; Security Recovery
              </h2>
            </div>

            <p className="text-sm leading-relaxed text-slate-600">
              Need to rotate your Campus Plus password? Trigger a secure
              password reset link sent exclusively to your verified institutional
              address (<strong>{initialProfile.email}</strong>).
            </p>

            <button
              type="button"
              disabled={resetSending}
              onClick={() => void handleRequestPasswordReset()}
              className="w-full rounded-xl border border-slate-300 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50"
            >
              {resetSending
                ? "Sending reset link..."
                : "Send Password Reset Email"}
            </button>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
              <p className="font-semibold text-slate-900">
                Session &amp; Role Isolation
              </p>
              <p className="mt-1">
                All portal routes and API requests validate your active database
                role and HTTP-only session cookie server-side.
              </p>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
