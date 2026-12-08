import Link from "next/link";
import { ApplicationError } from "@/shared/application";
import { isProductionEnvironment } from "@/shared/config/env";
import { DomainError } from "@/shared/domain";
import { createRequestContainer } from "@/shared/infrastructure/composition";
import type { VerifiedIdentityContext } from "@/modules/identity";
import {
  AppShell,
  ClipboardCheckIcon,
  ClockIcon,
  FolderCheckIcon,
  PublicUtilityShell,
  ShieldCheckIcon,
  getRoleHomePath,
  getRoleNavItems,
} from "@/presentation";

export const dynamic = "force-dynamic";

export default async function HelpPage() {
  let activeActor: VerifiedIdentityContext | null = null;

  try {
    const container = await createRequestContainer();
    activeActor = await container.resolveCallerIdentity();
  } catch (error) {
    if (
      (error instanceof DomainError && error.code === "FORBIDDEN") ||
      (error instanceof ApplicationError &&
        (error.code === "UNAUTHENTICATED" || error.code === "FORBIDDEN"))
    ) {
      activeActor = null;
    } else if (
      !isProductionEnvironment() &&
      error instanceof Error &&
      (error.message.includes("CONFIG_ERROR") || error.message.includes("Supabase"))
    ) {
      activeActor = null;
    } else {
      throw error;
    }
  }

  const content = (
    <div className="space-y-6">
      <div className="space-y-2 border-b border-slate-200 pb-5">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-900">
          <ShieldCheckIcon className="h-3.5 w-3.5 text-indigo-700" />
          <span>R. C. Patel Institute of Technology, Shirpur</span>
        </span>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Help &amp; Grievance Workflow Guide
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-slate-600">
          Operational reference for grievance intake, attachment verification,
          SLA tracking, pre-closure dispute review, and role-scoped privacy.
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <section className="cp-card-elevated space-y-3 rounded-2xl border border-slate-200/90 bg-white p-6">
          <div className="flex items-center gap-2">
            <FolderCheckIcon className="h-4 w-4 text-indigo-800" />
            <h2 className="font-display text-base font-bold text-slate-900">
              Submission &amp; Verified Attachments
            </h2>
          </div>
          <ul className="space-y-2 text-sm leading-relaxed text-slate-600">
            <li>
              Each submitted complaint receives a unique server-generated{" "}
              <span className="font-mono text-xs font-semibold text-slate-800">
                CMP-...
              </span>{" "}
              tracking reference with Idempotency-Key deduplication.
            </li>
            <li>
              Students may attach up to <strong>3 files</strong> (JPEG, PNG, or
              PDF, max <strong>5 MiB</strong> each). All uploads undergo private
              magic-byte verification before attachment links activate.
            </li>
          </ul>
        </section>

        <section className="cp-card-elevated space-y-3 rounded-2xl border border-slate-200/90 bg-white p-6">
          <div className="flex items-center gap-2">
            <ClockIcon className="h-4 w-4 text-teal-700" />
            <h2 className="font-display text-base font-bold text-slate-900">
              Business-Hours SLA &amp; Escalations
            </h2>
          </div>
          <ul className="space-y-2 text-sm leading-relaxed text-slate-600">
            <li>
              Departmental SLA timers follow institution-configured business hours
              and academic holidays, pausing automatically while awaiting
              complainant clarification.
            </li>
            <li>
              Unresolved breached cases escalate sequentially to{" "}
              <strong>Level 1 (HOD)</strong> and{" "}
              <strong>Level 2 (Director)</strong>.
            </li>
          </ul>
        </section>

        <section className="cp-card-elevated space-y-3 rounded-2xl border border-slate-200/90 bg-white p-6">
          <div className="flex items-center gap-2">
            <ClipboardCheckIcon className="h-4 w-4 text-emerald-700" />
            <h2 className="font-display text-base font-bold text-slate-900">
              Resolution Verification &amp; Recurrence
            </h2>
          </div>
          <ul className="space-y-2 text-sm leading-relaxed text-slate-600">
            <li>
              When a grievance is marked <strong>Resolved</strong>, complainants
              can review the resolution summary and submit a pre-closure dispute
              within the active institutional dispute window.
            </li>
            <li>
              Once marked <strong>Closed</strong>, records become permanently
              immutable; repeat issues can be filed via{" "}
              <strong>Report Recurrence</strong> linked directly to the prior
              closed case.
            </li>
          </ul>
        </section>

        <section className="cp-card-elevated space-y-3 rounded-2xl border border-slate-200/90 bg-white p-6">
          <h2 className="font-display text-base font-bold text-slate-900">
            Account Provisioning &amp; Quick Navigation
          </h2>
          <p className="text-sm leading-relaxed text-slate-600">
            Access across Student, Faculty, HOD, Director, and Institutional
            Management portals is provisioned server-side. If your account displays{" "}
            <em>Pending Approval</em>, contact your department coordinator or
            Institutional Management.
          </p>
          <div className="flex flex-wrap gap-2.5 pt-1 text-xs font-semibold">
            {activeActor ? (
              <>
                <Link
                  href={getRoleHomePath(activeActor.role)}
                  className="rounded-xl bg-indigo-900 px-3.5 py-2 text-white hover:bg-indigo-950"
                >
                  Return to Workspace
                </Link>
                <Link
                  href="/profile"
                  className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-slate-800 hover:bg-slate-50"
                >
                  Profile &amp; Settings
                </Link>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-xl bg-indigo-900 px-3.5 py-2 text-white hover:bg-indigo-950"
                >
                  Sign In to Portal
                </Link>
                <Link
                  href="/"
                  className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-slate-800 hover:bg-slate-50"
                >
                  Campus Plus Home
                </Link>
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );

  if (activeActor) {
    return (
      <AppShell
        role={activeActor.role}
        userFullName={activeActor.fullName}
        departmentLabel={activeActor.departmentId ? "Assigned Dept" : null}
        notificationsHref={
          activeActor.role === "Student" ? "/student/notifications" : undefined
        }
        navItems={getRoleNavItems(activeActor.role)}
      >
        {content}
      </AppShell>
    );
  }

  return <PublicUtilityShell activeRoute="help">{content}</PublicUtilityShell>;
}
