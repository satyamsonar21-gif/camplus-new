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
    <div className="min-h-screen bg-gradient-to-b from-[#f4f7fe] via-[#f8faff] to-white text-slate-900">
      <header className="border-b border-blue-100/90 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-sm shadow-blue-600/20"
            >
              <ShieldCheckIcon className="h-5 w-5" />
            </span>
            <div className="leading-tight">
              <span className="font-display block text-sm font-extrabold tracking-tight text-slate-900">
                Campus Plus
              </span>
              <span className="block text-[11px] font-medium text-slate-500">
                RCPIT, Shirpur
              </span>
            </div>
          </Link>

          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-200 hover:bg-blue-50/50 hover:text-blue-700"
          >
            <ArrowLeftIcon className="h-3.5 w-3.5" />
            <span>Back to Login</span>
          </Link>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12"
      >
        <div className="mb-8 text-center">
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
            Create Your Campus Plus Account
          </h1>
          <p className="mt-2 text-sm text-slate-600 sm:text-base">
            Join your institution&apos;s digital complaint resolution platform.
          </p>
        </div>

        <RegisterForm
          initialRole={initialRole}
          initialDepartments={initialDepartments}
        />
      </main>
    </div>
  );
}
