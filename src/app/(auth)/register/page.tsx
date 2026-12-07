import Link from "next/link";
import { redirect } from "next/navigation";
import { ApplicationError } from "@/shared/application";
import { isProductionEnvironment } from "@/shared/config/env";
import { CAMPUS_ROLES, DomainError, type CampusRole } from "@/shared/domain";
import {
  createAuthCallbackContainer,
  createRequestContainer,
} from "@/shared/infrastructure/composition";
import { hasSupabaseAuthSessionCookie } from "../../_lib/session-cookie";
import { ArrowLeftIcon, ShieldCheckIcon, getRoleHomePath } from "@/presentation";
import {
  RegisterForm,
  type PublicDepartmentItem,
} from "@/modules/identity/presentation";

export const dynamic = "force-dynamic";

function parseRoleParam(rawRole?: string): CampusRole | null {
  if (!rawRole) return null;
  const trimmed = rawRole.trim();
  const matched = CAMPUS_ROLES.find(
    (r) => r.toLowerCase() === trimmed.toLowerCase()
  );
  return matched ?? null;
}

export default async function RegisterPage({
  searchParams,
}: {
  readonly searchParams: Promise<{ role?: string }>;
}) {
  const params = await searchParams;
  let redirectTarget: string | null = null;
  let initialDepartments: readonly PublicDepartmentItem[] = [];

  if (await hasSupabaseAuthSessionCookie()) {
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
        // Non-production dev/build without configured Supabase renders registration UI cleanly
      } else {
        throw error;
      }
    }
  }

  if (redirectTarget) {
    redirect(redirectTarget);
  }

  try {
    const authContainer = await createAuthCallbackContainer();
    initialDepartments =
      await authContainer.listPublicDepartmentsUseCase.execute();
  } catch (error) {
    if (
      !isProductionEnvironment() &&
      error instanceof Error &&
      (error.message.includes("CONFIG_ERROR") ||
        error.message.includes("Supabase"))
    ) {
      initialDepartments = [];
    }
  }

  const initialRole = parseRoleParam(params?.role);

  return (
    <div className="min-h-screen bg-[#e9edf3] px-4 py-8 text-slate-900 sm:px-6 sm:py-12">
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-2xl">
        <section
          aria-label="Create Your Campus Plus Account"
          className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xl shadow-slate-900/5 sm:p-8"
        >
          {/* Compact Top Card Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <Link href="/" className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0f2d5c] text-white shadow-sm"
              >
                <ShieldCheckIcon className="h-4 w-4" />
              </span>
              <span className="leading-tight">
                <span className="block text-sm font-extrabold tracking-tight text-[#0f2d5c]">
                  Campus Plus
                </span>
                <span className="block text-[11px] font-medium text-slate-500">
                  RCPIT, Shirpur
                </span>
              </span>
            </Link>

            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-[#0f2d5c] transition-colors hover:bg-slate-100"
            >
              <ArrowLeftIcon className="h-3.5 w-3.5" />
              <span>Back to Login</span>
            </Link>
          </div>

          {/* Card Heading */}
          <div className="mt-6 text-center">
            <h1 className="text-2xl font-extrabold tracking-tight text-[#0f2d5c] sm:text-[1.75rem]">
              Create Your RCPIT Campus Plus Account
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 sm:text-base">
              Join Shirpur&apos;s premier digital resolution and campus platform.
            </p>
          </div>

          <div className="mt-7">
            <RegisterForm
              initialRole={initialRole}
              initialDepartments={initialDepartments}
            />
          </div>
        </section>
      </main>
    </div>
  );
}
