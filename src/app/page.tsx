import Link from "next/link";
import { redirect } from "next/navigation";
import { ApplicationError } from "@/shared/application";
import { isProductionEnvironment } from "@/shared/config/env";
import { DomainError } from "@/shared/domain";
import { createRequestContainer } from "@/shared/infrastructure/composition";
import { getRoleHomePath } from "@/presentation";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let redirectTarget: string | null = null;

  try {
    const container = await createRequestContainer();
    const actor = await container.resolveCallerIdentity();
    redirectTarget = getRoleHomePath(actor.role);
  } catch (error) {
    if (error instanceof DomainError && error.code === "FORBIDDEN") {
      redirectTarget = "/pending-approval";
    } else if (error instanceof ApplicationError) {
      if (error.code === "FORBIDDEN") {
        redirectTarget = "/pending-approval";
      } else if (error.code !== "UNAUTHENTICATED") {
        throw error;
      }
    } else if (
      !isProductionEnvironment() &&
      error instanceof Error &&
      (error.message.includes("CONFIG_ERROR") ||
        error.message.includes("Supabase"))
    ) {
      // Non-production dev/build without configured Supabase renders institutional entry page
    } else {
      throw error;
    }
  }

  if (redirectTarget) {
    redirect(redirectTarget);
  }

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-12"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-8 shadow-sm sm:p-10">
        <div className="inline-flex items-center gap-2 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-900">
          <span>Institutional Grievance Portal</span>
        </div>

        <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          Campus Plus
        </h1>
        <p className="mt-3 text-base text-slate-600">
          Campus Complaint &amp; Grievance Resolution System with verified
          role-based workflows, database-governed SLA tracking, confidential
          case handling, and institutional auditability.
        </p>

        <dl className="mt-6 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700 sm:grid-cols-3">
          <div>
            <dt className="font-semibold text-slate-900">Verified Identity</dt>
            <dd className="mt-0.5">
              Institutional SSO and server-provisioned access control.
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-slate-900">SLA Accountability</dt>
            <dd className="mt-0.5">
              Business-hours SLA tracking and structured departmental escalation.
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-slate-900">Audit Integrity</dt>
            <dd className="mt-0.5">
              Immutable case audit trail and closed-case protection.
            </dd>
          </div>
        </dl>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link
            href="/login"
            className="inline-flex items-center justify-center rounded-lg bg-sky-700 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-sky-800"
          >
            Sign in to Campus Plus
          </Link>
        </div>
      </div>
    </main>
  );
}
