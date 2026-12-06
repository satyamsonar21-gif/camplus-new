import Link from "next/link";
import { redirect } from "next/navigation";
import { ApplicationError } from "@/shared/application";
import { DomainError } from "@/shared/domain";
import { createRequestContainer } from "@/shared/infrastructure/composition";
import type { VerifiedIdentityContext } from "@/modules/identity";
import {
  AppShell,
  ArrowRightIcon,
  LockIcon,
  ShieldCheckIcon,
  getRoleDisplayName,
  getRoleHomePath,
  getRoleNavItems,
} from "@/presentation";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  let actor: VerifiedIdentityContext | null = null;
  let departmentDisplay = "Institutional Scope (Cross-Department)";

  try {
    const container = await createRequestContainer();
    actor = await container.resolveCallerIdentity();

    if (actor.departmentId) {
      const taxonomy = await container.listActiveReferenceTaxonomyUseCase.execute(actor);
      const matched = taxonomy.departments.find((d) => d.id === actor?.departmentId);
      if (matched) {
        departmentDisplay = `${matched.name} (${matched.code})`;
      } else {
        departmentDisplay = "Assigned Department";
      }
    }
  } catch (error) {
    if (error instanceof DomainError && error.code === "FORBIDDEN") {
      redirect("/pending-approval");
    }
    if (error instanceof ApplicationError) {
      if (error.code === "UNAUTHENTICATED") {
        redirect("/login?next=/profile");
      }
      if (error.code === "FORBIDDEN") {
        redirect("/pending-approval");
      }
    }
    throw error;
  }

  if (!actor) {
    redirect("/login?next=/profile");
  }

  const initials = actor.fullName
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || "CP";

  const roleHomeHref = getRoleHomePath(actor.role);

  return (
    <AppShell
      role={actor.role}
      userFullName={actor.fullName}
      departmentLabel={actor.departmentId ? departmentDisplay : null}
      notificationsHref={actor.role === "Student" ? "/student/notifications" : undefined}
      navItems={getRoleNavItems(actor.role)}
    >
      <div className="max-w-4xl space-y-6">
        <section className="cp-card-elevated rounded-2xl border border-slate-200/90 bg-white p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex min-w-0 items-center gap-4">
              <span
                aria-hidden="true"
                className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-indigo-950 font-display text-lg font-bold tracking-wider text-white shadow-xs"
              >
                {initials}
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display truncate text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                    {actor.fullName}
                  </h1>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-900">
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-emerald-600"
                    />
                    <span>Active Account</span>
                  </span>
                </div>
                <p className="mt-1 truncate text-sm text-slate-600">
                  {actor.email}
                </p>
              </div>
            </div>

            <Link
              href={roleHomeHref}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-indigo-900 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-indigo-950 sm:text-sm"
            >
              <span>Return to {getRoleDisplayName(actor.role)}</span>
              <ArrowRightIcon className="h-4 w-4" />
            </Link>
          </div>
        </section>

        <div className="grid gap-5 md:grid-cols-2">
          <section className="cp-card-elevated space-y-4 rounded-2xl border border-slate-200/90 bg-white p-6">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <ShieldCheckIcon className="h-4 w-4 text-indigo-800" />
              <h2 className="font-display text-base font-bold text-slate-900">
                Verified Institutional Identity
              </h2>
            </div>

            <dl className="space-y-3 text-sm">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Primary Role Scope
                </dt>
                <dd className="mt-1 font-semibold text-slate-900">
                  {getRoleDisplayName(actor.role)} ({actor.role})
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Active Assigned Roles
                </dt>
                <dd className="mt-1.5 flex flex-wrap gap-1.5">
                  {actor.activeRoles.map((assignedRole) => (
                    <span
                      key={assignedRole}
                      className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-950"
                    >
                      {assignedRole}
                    </span>
                  ))}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Department Affiliation
                </dt>
                <dd className="mt-1 font-medium text-slate-900">
                  {departmentDisplay}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Account Status
                </dt>
                <dd className="mt-1 font-medium capitalize text-slate-900">
                  {actor.accountStatus.replace(/_/g, " ")}
                </dd>
              </div>
            </dl>
          </section>

          <section className="cp-card-elevated space-y-4 rounded-2xl border border-slate-200/90 bg-white p-6">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <LockIcon className="h-4 w-4 text-teal-700" />
              <h2 className="font-display text-base font-bold text-slate-900">
                Access Governance &amp; Privacy
              </h2>
            </div>

            <p className="text-sm leading-relaxed text-slate-600">
              Your campus identity, role assignments, and departmental boundaries
              are provisioned server-side and enforced in PostgreSQL Row-Level
              Security policies.
            </p>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-700">
              <p className="font-semibold text-slate-900">
                Separation of Duties Protection
              </p>
              <p className="mt-1">
                Self-service privilege elevation and department reassignment are
                disabled. To request a department correction or privileged role
                review, contact Institutional Management.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-semibold">
              <Link href="/help" className="text-indigo-800 hover:underline">
                Help &amp; Grievance Guide &rarr;
              </Link>
              <Link href="/privacy" className="text-slate-600 hover:text-indigo-900 hover:underline">
                Privacy Policy
              </Link>
              <Link href="/terms" className="text-slate-600 hover:text-indigo-900 hover:underline">
                Terms of Use
              </Link>
            </div>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
