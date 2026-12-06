import Link from "next/link";
import { redirect } from "next/navigation";
import { ApplicationError } from "@/shared/application";
import { isProductionEnvironment } from "@/shared/config/env";
import { DomainError } from "@/shared/domain";
import { createRequestContainer } from "@/shared/infrastructure/composition";
import {
  ArrowRightIcon,
  BarChartIcon,
  BuildingIcon,
  CheckCircleIcon,
  ClipboardCheckIcon,
  ClockIcon,
  FilePlusIcon,
  FolderCheckIcon,
  HeroLifecyclePreview,
  InboxStackIcon,
  LandingFeatureCard,
  LandingSecurityCard,
  LandingWorkspaceCard,
  LockIcon,
  PublicLandingMobileNav,
  ShieldCheckIcon,
  SlidersIcon,
  UsersIcon,
  getRoleHomePath,
} from "@/presentation";

export const dynamic = "force-dynamic";

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Verified Submission",
    description:
      "Authenticated students submit structured complaints with idempotent tracking references and verified attachments (JPEG, PNG, PDF up to 5 MiB).",
    Icon: FilePlusIcon,
  },
  {
    step: "02",
    title: "Department Review & Assignment",
    description:
      "Department HODs review incoming cases, adjust priority or category when needed, forward across departments, or assign departmental Faculty handlers.",
    Icon: InboxStackIcon,
  },
  {
    step: "03",
    title: "Investigation & Clarification",
    description:
      "Assigned handlers investigate findings, record confidential internal notes hidden from complainants, and request student clarifications while SLA clocks pause.",
    Icon: ClockIcon,
  },
  {
    step: "04",
    title: "Verification & Immutable Closure",
    description:
      "Resolutions allow student dispute review within the configured window before Director or HOD permanent Closure, with recurrence linkage for repeat issues.",
    Icon: CheckCircleIcon,
  },
] as const;

const ROLE_WORKSPACES = [
  {
    role: "Student",
    badge: "Complainant Portal",
    description:
      "Raise verified departmental grievances, upload signed evidence attachments, answer handler clarifications, dispute unverified resolutions, and report recurrences.",
    primaryAction: "Submit & track complaints",
    Icon: FilePlusIcon,
    spanClass: "lg:col-span-2",
  },
  {
    role: "Faculty",
    badge: "Assigned Handler",
    description:
      "Process strictly assigned departmental cases, post internal investigation notes, request clarifications, propose resolutions, or escalate blocked cases.",
    primaryAction: "Handle assigned cases",
    Icon: FolderCheckIcon,
    spanClass: "lg:col-span-2",
  },
  {
    role: "HOD",
    badge: "Department Oversight",
    description:
      "Triage departmental complaint queues, assign faculty handlers, override priority, forward out-of-scope issues, escalate to Director, and inspect department analytics.",
    primaryAction: "Triage & assign workload",
    Icon: BuildingIcon,
    spanClass: "lg:col-span-2",
  },
  {
    role: "Director",
    badge: "Institution Executive",
    description:
      "Supervise escalated grievances across every department, resolve complex cross-department disputes, inspect k-anonymized trends, and execute permanent closure.",
    primaryAction: "Oversee escalations & close",
    Icon: BarChartIcon,
    spanClass: "lg:col-span-3",
  },
  {
    role: "Institutional Management",
    badge: "Governance & Policy",
    description:
      "Configure departments, categories, SLA business hours, and escalation rules, provision staff roles with separation of duties, and inspect immutable admin audit trails.",
    primaryAction: "Configure policies & governance",
    Icon: SlidersIcon,
    spanClass: "lg:col-span-3",
  },
] as const;

const SECURITY_PILLARS = [
  {
    title: "Row-Level Security (RLS)",
    detail:
      "PostgreSQL enforces per-role and per-department read/write scoping directly in SQL policies and SECURITY INVOKER RPCs.",
    Icon: ShieldCheckIcon,
  },
  {
    title: "Private Verified Attachments",
    detail:
      "2-phase signed uploads in a private Storage bucket verify JPEG/PNG/PDF magic bytes (max 5 MiB, max 3 files) and purge spoofed uploads.",
    Icon: FolderCheckIcon,
  },
  {
    title: "Confidential Internal Notes",
    detail:
      "Handlers-only investigation notes are stripped server-side from complainant APIs, UI timelines, and notifications.",
    Icon: LockIcon,
  },
  {
    title: "Immutable Audit History",
    detail:
      "Every complaint transition and administrative change writes append-only audit records with DELETE and TRUNCATE blocked at the database layer.",
    Icon: ClipboardCheckIcon,
  },
] as const;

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
    <div className="min-h-screen bg-[#f4f6fb] text-slate-900">
      {/* Sticky Glass Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-950 via-indigo-900 to-indigo-700 text-xs font-bold tracking-wider text-white shadow-xs"
            >
              CP
            </span>
            <div className="leading-tight">
              <span className="block text-sm font-bold tracking-tight text-slate-900">
                Campus Plus
              </span>
              <span className="block text-[11px] font-medium text-slate-500">
                RCPIT, Shirpur
              </span>
            </div>
          </Link>

          <nav
            aria-label="Landing page navigation"
            className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex"
          >
            <a
              href="#how-it-works"
              className="transition-colors hover:text-indigo-900"
            >
              How It Works
            </a>
            <a
              href="#workspaces"
              className="transition-colors hover:text-indigo-900"
            >
              Workspaces
            </a>
            <a
              href="#security"
              className="transition-colors hover:text-indigo-900"
            >
              Security
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            <PublicLandingMobileNav />
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-900 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:bg-indigo-950 hover:shadow-md sm:px-4 sm:text-sm"
            >
              <span>Sign In</span>
              <ArrowRightIcon className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1}>
        {/* Full-Width Hero Section */}
        <section className="cp-hero-grid cp-institutional-backdrop relative overflow-hidden border-b border-slate-200/80">
          <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-12 lg:gap-10 lg:px-8 lg:py-24">
            <div className="cp-page-enter lg:col-span-7">
              <span className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-white/90 px-3.5 py-1 text-xs font-semibold text-indigo-900 shadow-2xs">
                <ShieldCheckIcon className="h-3.5 w-3.5 text-indigo-700" />
                <span>R. C. Patel Institute of Technology, Shirpur</span>
              </span>

              <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-slate-950 sm:text-5xl lg:text-[3.25rem] lg:leading-[1.1]">
                Transparent, Accountable Campus Grievance Resolution
              </h1>

              <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
                A unified institutional portal connecting Students, Faculty,
                Department Heads, the Director, and Institutional Management
                through verified intake, business-hours SLA accountability, and
                immutable case resolution records.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <Link
                  href="/login"
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-900 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:bg-indigo-950 hover:shadow-md"
                >
                  <span>Sign In to Portal</span>
                  <ArrowRightIcon className="h-4 w-4" />
                </Link>
                <a
                  href="#how-it-works"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 shadow-2xs transition-colors hover:border-indigo-300 hover:bg-slate-50"
                >
                  <span>How It Works</span>
                </a>
              </div>

              <dl className="mt-10 grid gap-4 border-t border-slate-200/90 pt-6 sm:grid-cols-3">
                <div className="flex items-start gap-2.5">
                  <UsersIcon className="mt-0.5 h-4 w-4 shrink-0 text-indigo-700" />
                  <div>
                    <dt className="text-xs font-bold uppercase tracking-wide text-slate-900">
                      5 Scoped Roles
                    </dt>
                    <dd className="mt-0.5 text-xs text-slate-600">
                      Server-provisioned institutional access
                    </dd>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <ClockIcon className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
                  <div>
                    <dt className="text-xs font-bold uppercase tracking-wide text-slate-900">
                      Business-Hours SLA
                    </dt>
                    <dd className="mt-0.5 text-xs text-slate-600">
                      Automated holiday-aware escalation rules
                    </dd>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <LockIcon className="mt-0.5 h-4 w-4 shrink-0 text-indigo-700" />
                  <div>
                    <dt className="text-xs font-bold uppercase tracking-wide text-slate-900">
                      Confidential Notes
                    </dt>
                    <dd className="mt-0.5 text-xs text-slate-600">
                      Server-redacted handler telemetry
                    </dd>
                  </div>
                </div>
              </dl>
            </div>

            {/* Right Column: Interactive Illustrative Complaint Lifecycle Card */}
            <div className="lg:col-span-5">
              <HeroLifecyclePreview />
            </div>
          </div>
        </section>

        {/* How Campus Plus Works */}
        <section
          id="how-it-works"
          className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20"
        >
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-wider text-indigo-800">
              End-to-End Lifecycle
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              How Campus Plus Works
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-600 sm:text-base">
              Every grievance moves through database-governed workflow states
              with clear ownership, verifiable evidence, and complete
              accountability.
            </p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {WORKFLOW_STEPS.map((item, idx) => {
              const StepIcon = item.Icon;
              return (
                <LandingFeatureCard
                  key={item.step}
                  index={idx}
                  step={item.step}
                  title={item.title}
                  description={item.description}
                  icon={<StepIcon className="h-5 w-5" />}
                />
              );
            })}
          </div>
        </section>

        {/* Five Role-Based Workspaces */}
        <section
          id="workspaces"
          className="border-t border-slate-200/80 bg-white py-16 lg:py-20"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-2xl">
                <p className="text-xs font-bold uppercase tracking-wider text-indigo-800">
                  Role-Scoped Architecture
                </p>
                <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                  Five Dedicated Institutional Workspaces
                </h2>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-600 sm:text-base">
                  Each authenticated role receives only the views, actions, and
                  anonymized analytics authorized for their institutional scope.
                </p>
              </div>
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-800 transition-colors hover:text-indigo-950"
              >
                <span>Access your workspace</span>
                <ArrowRightIcon className="h-4 w-4" />
              </Link>
            </div>

            <div className="mt-10 grid gap-5 lg:grid-cols-6">
              {ROLE_WORKSPACES.map((ws, idx) => {
                const WsIcon = ws.Icon;
                return (
                  <LandingWorkspaceCard
                    key={ws.role}
                    index={idx}
                    role={ws.role}
                    badge={ws.badge}
                    description={ws.description}
                    primaryAction={ws.primaryAction}
                    spanClass={ws.spanClass}
                    icon={<WsIcon className="h-5 w-5" />}
                  />
                );
              })}
            </div>
          </div>
        </section>

        {/* Security & Accountability Strip */}
        <section
          id="security"
          className="cp-dark-mesh bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 py-16 text-white lg:py-20"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-400/30 bg-teal-400/10 px-3 py-1 text-xs font-semibold text-teal-200">
                <ShieldCheckIcon className="h-3.5 w-3.5" />
                Database-Enforced Security Controls
              </span>
              <h2 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
                Built for Confidentiality, Non-Repudiation &amp; Audit Integrity
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-indigo-100/85 sm:text-base">
                Every workflow guard executes inside PostgreSQL security
                helpers alongside strict presentation boundary enforcement.
              </p>
            </div>

            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {SECURITY_PILLARS.map((pillar, idx) => {
                const PillarIcon = pillar.Icon;
                return (
                  <LandingSecurityCard
                    key={pillar.title}
                    index={idx}
                    title={pillar.title}
                    detail={pillar.detail}
                    icon={<PillarIcon className="h-5 w-5" />}
                  />
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Clean Institutional Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 py-8 text-xs text-slate-600 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-950 text-[10px] font-bold text-white"
            >
              CP
            </span>
            <p className="font-medium text-slate-700">
              R. C. Patel Institute of Technology, Shirpur — Campus Plus
              Grievance Resolution System
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <a href="#how-it-works" className="hover:text-indigo-900">
              How It Works
            </a>
            <a href="#workspaces" className="hover:text-indigo-900">
              Workspaces
            </a>
            <a href="#security" className="hover:text-indigo-900">
              Security
            </a>
            <Link href="/help" className="hover:text-indigo-900">
              Help
            </Link>
            <Link href="/privacy" className="hover:text-indigo-900">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-indigo-900">
              Terms
            </Link>
            <Link
              href="/login"
              className="font-semibold text-indigo-900 hover:underline"
            >
              Sign In
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
