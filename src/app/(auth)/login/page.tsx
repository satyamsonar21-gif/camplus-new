import { redirect } from "next/navigation";
import { ApplicationError } from "@/shared/application";
import { isProductionEnvironment } from "@/shared/config/env";
import { DomainError } from "@/shared/domain";
import { createRequestContainer } from "@/shared/infrastructure/composition";
import { getRoleHomePath } from "@/presentation";
import { LoginForm } from "@/modules/identity/presentation";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  readonly searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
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
      // Non-production local build without Supabase still renders sign-in UI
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
      className="cp-institutional-backdrop flex min-h-screen items-center justify-center bg-[#f4f6fb] px-4 py-12"
    >
      <div className="grid w-full max-w-4xl overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-xl lg:grid-cols-5">
        <aside className="hidden flex-col justify-between bg-gradient-to-br from-indigo-950 via-indigo-900 to-slate-900 p-8 text-white lg:col-span-2 lg:flex">
          <div>
            <span className="inline-flex items-center rounded-full border border-indigo-400/30 bg-white/10 px-3 py-1 text-xs font-semibold text-indigo-100">
              RCPIT, Shirpur
            </span>
            <h2 className="mt-5 text-2xl font-bold tracking-tight">
              Campus Plus
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-indigo-100/90">
              Verified grievance intake, SLA escalation tracking, and immutable
              institutional resolution records.
            </p>
          </div>
          <ul className="space-y-2 border-t border-white/15 pt-5 text-xs text-indigo-100">
            <li>&bull; Row-level database security per role</li>
            <li>&bull; Private verified evidence storage</li>
            <li>&bull; Confidential internal handler notes</li>
          </ul>
        </aside>

        <div className="p-8 sm:p-10 lg:col-span-3">
          <div className="mb-6">
            <p className="text-xs font-semibold uppercase tracking-wide text-indigo-800">
              Campus Plus &middot; R. C. Patel Institute of Technology
            </p>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
              Institutional Sign In
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Authenticate with your institutional account to access your
              authorized grievance workspace.
            </p>
          </div>

          <LoginForm nextPath={params?.next ?? null} />
        </div>
      </div>
    </main>
  );
}
