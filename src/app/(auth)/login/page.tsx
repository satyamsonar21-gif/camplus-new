import Link from "next/link";
import { redirect } from "next/navigation";
import { ApplicationError } from "@/shared/application";
import { isProductionEnvironment } from "@/shared/config/env";
import { DomainError } from "@/shared/domain";
import { createRequestContainer } from "@/shared/infrastructure/composition";
import {
  ArrowLeftIcon,
  ClipboardCheckIcon,
  FolderCheckIcon,
  ShieldCheckIcon,
  getRoleHomePath,
} from "@/presentation";
import { LoginForm } from "@/modules/identity/presentation";

export const dynamic = "force-dynamic";

const LOGIN_FEATURES = [
  {
    title: "Role-Scoped Access",
    detail:
      "Server-enforced permissions isolate Student, Faculty, HOD, Director, and Management workspaces.",
    Icon: ShieldCheckIcon,
  },
  {
    title: "Private Evidence Storage",
    detail:
      "Verified JPEG, PNG, and PDF uploads stored in private buckets with magic-byte validation.",
    Icon: FolderCheckIcon,
  },
  {
    title: "Immutable Resolution Audit",
    detail:
      "Every assignment, clarification, escalation, and closure leaves an append-only audit trail.",
    Icon: ClipboardCheckIcon,
  },
] as const;

export default async function LoginPage({
  searchParams,
}: {
  readonly searchParams: Promise<{ next?: string; error?: string }>;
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
      className="grid min-h-screen bg-white lg:grid-cols-2"
    >
      {/* Left Half: Full-Height Institutional Brand Panel */}
      <aside className="cp-dark-mesh relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-slate-950 via-indigo-950 to-indigo-900 p-10 text-white lg:flex xl:p-14">
        <div
          aria-hidden="true"
          className="cp-mesh-orb pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-indigo-500/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          style={{ animationDelay: "-4s" }}
          className="cp-mesh-orb pointer-events-none absolute -bottom-24 -right-24 h-80 w-80 rounded-full bg-teal-400/15 blur-3xl"
        />

        <div className="relative z-10 flex items-center gap-3.5">
          <span
            aria-hidden="true"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/20 bg-white/10 text-sm font-bold tracking-wider text-white shadow-sm backdrop-blur-xs"
          >
            CP
          </span>
          <div>
            <p className="font-display text-base font-bold tracking-tight text-white">
              Campus Plus
            </p>
            <p className="text-xs font-medium text-indigo-200">
              R. C. Patel Institute of Technology, Shirpur
            </p>
          </div>
        </div>

        <div className="relative z-10 my-auto max-w-lg py-10">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-400/30 bg-teal-400/10 px-3 py-1 text-xs font-semibold text-teal-200">
            <ShieldCheckIcon className="h-3.5 w-3.5" />
            <span>Institutional Grievance Portal</span>
          </span>

          <h2 className="font-display mt-5 text-3xl font-extrabold tracking-tight text-white xl:text-4xl">
            Accountable Grievance Resolution for Every Campus Role
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-indigo-100/90 xl:text-base">
            Sign in with your verified institutional account to submit cases,
            review departmental escalations, and track SLA resolution
            timelines.
          </p>

          <ul className="mt-8 space-y-3.5">
            {LOGIN_FEATURES.map((feat, idx) => {
              const FeatureIcon = feat.Icon;
              return (
                <li
                  key={feat.title}
                  style={{ animationDelay: `${idx * 80}ms` }}
                  className="cp-stagger-item flex items-start gap-3.5 rounded-2xl border border-white/15 bg-white/8 p-4 shadow-lg backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-white/25 hover:bg-white/12"
                >
                  <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/12 text-teal-300 ring-1 ring-white/15">
                    <FeatureIcon className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="font-display text-sm font-semibold text-white">
                      {feat.title}
                    </h3>
                    <p className="mt-0.5 text-xs leading-relaxed text-indigo-100/85">
                      {feat.detail}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-5 text-xs text-indigo-200">
          <span>Verified Institutional Identity · RLS Enforced</span>
          <span className="inline-flex items-center gap-1.5 font-medium text-teal-200">
            <span
              aria-hidden="true"
              className="h-2 w-2 animate-pulse rounded-full bg-teal-400"
            />
            5 Role Portals Active
          </span>
        </div>
      </aside>

      {/* Right Half: Full-Height Spacious Sign-In Canvas */}
      <div className="flex min-h-screen flex-col justify-between bg-white px-6 py-8 sm:px-12 lg:px-16">
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-indigo-200 hover:bg-indigo-50/60 hover:text-indigo-900"
          >
            <ArrowLeftIcon className="h-3.5 w-3.5" />
            <span>Back to Home</span>
          </Link>

          <div className="flex items-center gap-2 lg:hidden">
            <span
              aria-hidden="true"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-900 text-xs font-bold text-white"
            >
              CP
            </span>
            <span className="text-xs font-bold text-slate-800">
              RCPIT, Shirpur
            </span>
          </div>
        </div>

        <div className="mx-auto my-auto w-full max-w-md py-10">
          <div className="mb-7">
            <p className="text-xs font-bold uppercase tracking-wider text-indigo-800">
              Campus Plus &middot; R. C. Patel Institute of Technology
            </p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Institutional Sign In
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Authenticate with your institutional credentials to access your
              role-verified workspace.
            </p>
          </div>

          <LoginForm
            nextPath={params?.next ?? null}
            oauthError={params?.error ?? null}
          />
        </div>

        <p className="text-center text-xs text-slate-500 lg:text-left">
          Protected by server-verified role provisioning and PostgreSQL RLS
          policies.
        </p>
      </div>
    </main>
  );
}
