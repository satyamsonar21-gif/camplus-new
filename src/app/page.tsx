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
      className="cp-institutional-backdrop flex min-h-screen flex-col items-center justify-center bg-[#f4f6fb] px-4 py-12"
    >
      <div className="cp-page-enter grid w-full max-w-4xl overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-xl lg:grid-cols-5">
        <div className="flex flex-col justify-between bg-gradient-to-br from-indigo-950 via-indigo-900 to-slate-900 p-8 text-white sm:p-10 lg:col-span-2">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-400/30 bg-white/10 px-3 py-1 text-xs font-semibold tracking-wide text-indigo-100">
              <span>RCPIT, Shirpur</span>
            </div>
            <h1 className="mt-5 text-3xl font-bold tracking-tight sm:text-4xl">
              Campus Plus
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-indigo-100/90">
              R. C. Patel Institute of Technology&rsquo;s institutional complaint
              and grievance resolution platform.
            </p>
          </div>
          <p className="mt-8 border-t border-white/15 pt-4 text-xs text-indigo-200">
            Role-gated access for Student, Faculty, HOD, Director &amp;
            Institutional Management.
          </p>
        </div>

        <div className="flex flex-col justify-between p-8 sm:p-10 lg:col-span-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-900">
              Institutional Grievance Portal
            </span>
            <h2 className="mt-4 text-xl font-bold tracking-tight text-slate-900">
              Transparent, Accountable Resolution
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Campus Complaint &amp; Grievance Resolution System with verified
              role-based workflows, database-governed SLA tracking, confidential
              case handling, and institutional auditability.
            </p>

            <dl className="mt-6 grid gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4 text-xs text-slate-700 sm:grid-cols-3">
              <div>
                <dt className="font-semibold text-slate-900">Verified Identity</dt>
                <dd className="mt-1 leading-relaxed">
                  Institutional SSO and server-provisioned access control.
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-slate-900">SLA Accountability</dt>
                <dd className="mt-1 leading-relaxed">
                  Business-hours SLA tracking and structured departmental escalation.
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-slate-900">Audit Integrity</dt>
                <dd className="mt-1 leading-relaxed">
                  Immutable case audit trail and closed-case protection.
                </dd>
              </div>
            </dl>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/login"
              className="inline-flex items-center justify-center rounded-xl bg-indigo-800 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:bg-indigo-900 hover:shadow-md"
            >
              Sign in to Campus Plus
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
