import Link from "next/link";
import { redirect } from "next/navigation";
import { ApplicationError } from "@/shared/application";
import { isProductionEnvironment } from "@/shared/config/env";
import { DomainError, type CampusRole } from "@/shared/domain";
import { createRequestContainer } from "@/shared/infrastructure/composition";
import { hasSupabaseAuthSessionCookie } from "./_lib/session-cookie";
import {
  ArrowRightIcon,
  AwardIcon,
  BarChartIcon,
  BuildingIcon,
  CheckCircleIcon,
  ClipboardCheckIcon,
  ClockIcon,
  FilePlusIcon,
  FolderCheckIcon,
  GraduationCapIcon,
  HeroDashboardPreview,
  InboxStackIcon,
  LockIcon,
  MailIcon,
  MessageSquareIcon,
  PublicLandingMobileNav,
  ShieldCheckIcon,
  SlidersIcon,
  TrendingUpIcon,
  UsersIcon,
  getRoleHomePath,
} from "@/presentation";

export const dynamic = "force-dynamic";

const IMPACT_METRICS = [
  {
    value: "1,000+",
    label: "Active Students",
    detail: "Across engineering & academic departments",
  },
  {
    value: "250+",
    label: "Complaints Resolved",
    detail: "With documented evidence & sign-off",
  },
  {
    value: "20+",
    label: "Departments",
    detail: "Routed via structured HOD assignment",
  },
  {
    value: "98%",
    label: "Satisfaction Rate",
    detail: "Illustrative campus benchmark target",
  },
] as const;

const CORE_BENEFITS = [
  {
    title: "Transparency",
    detail:
      "Every complaint tracks clear milestone transitions, timestamps, and accountable roles.",
    Icon: CheckCircleIcon,
  },
  {
    title: "Accountability",
    detail:
      "Server-enforced ownership, confidential internal logs, and immutable audit trails.",
    Icon: ShieldCheckIcon,
  },
  {
    title: "Easy Tracking",
    detail:
      "Instant tracking references, real-time notifications, and 2-phase attachment verification.",
    Icon: InboxStackIcon,
  },
  {
    title: "Faster Resolution",
    detail:
      "Holiday-aware SLA clocks and automated supervisor escalation rules prevent stalls.",
    Icon: TrendingUpIcon,
  },
] as const;

const HOW_IT_WORKS_STEPS = [
  {
    step: "1",
    title: "Submit Your Complaint",
    description:
      "Students file a structured grievance by category and department with verified evidence attachments.",
    Icon: FilePlusIcon,
  },
  {
    step: "2",
    title: "Department Reviews",
    description:
      "The Department Head triages incoming cases, sets priority, or assigns an appropriate Faculty handler.",
    Icon: BuildingIcon,
  },
  {
    step: "3",
    title: "Faculty Investigates",
    description:
      "Assigned handlers investigate findings, record internal remarks, and request student clarifications.",
    Icon: MessageSquareIcon,
  },
  {
    step: "4",
    title: "Track Resolution",
    description:
      "Review the submitted resolution within the verification window before permanent archival closure.",
    Icon: AwardIcon,
  },
] as const;

const PLATFORM_FEATURES = [
  {
    title: "Easy Complaint Submission",
    description:
      "Guided intake with automatic department suggestion, idempotent tracking IDs, and binary-verified JPEG/PNG/PDF evidence.",
    Icon: FilePlusIcon,
  },
  {
    title: "Real-Time Status Tracking",
    description:
      "Live workflow progression across all 9 canonical lifecycle states with in-app notifications and clarification alerts.",
    Icon: ClockIcon,
  },
  {
    title: "Department-Level Assignment",
    description:
      "Structured triage by HODs with single-handler ownership, reassignment reasons, and cross-department forwarding.",
    Icon: BuildingIcon,
  },
  {
    title: "Transparent Resolution Process",
    description:
      "Pre-closure student dispute verification window paired with permanent immutable closure records and recurrence links.",
    Icon: ClipboardCheckIcon,
  },
  {
    title: "Escalation Management",
    description:
      "Automated SLA threshold monitoring and manual supervisory escalations directly to HOD and Director queues.",
    Icon: TrendingUpIcon,
  },
  {
    title: "Institutional Oversight",
    description:
      "Role-isolated k-anonymized analytics (k = 5 minimum cohort rule), CSV/JSON exports, and append-only audit logs.",
    Icon: BarChartIcon,
  },
] as const;

const CAMPUS_ROLES_SHOWCASE: readonly {
  readonly role: CampusRole;
  readonly label: string;
  readonly subtitle: string;
  readonly summary: string;
  readonly Icon: typeof GraduationCapIcon;
  readonly badgeClass: string;
  readonly iconBgClass: string;
}[] = [
  {
    role: "Student",
    label: "Student",
    subtitle: "Complainant Portal",
    summary:
      "Submit verified complaints, upload evidence, reply to clarifications, verify resolutions, or report recurrences.",
    Icon: GraduationCapIcon,
    badgeClass: "border-blue-200 bg-blue-50 text-blue-800",
    iconBgClass: "bg-blue-600 text-white",
  },
  {
    role: "Faculty",
    label: "Faculty",
    subtitle: "Assigned Handler",
    summary:
      "Investigate assigned grievances, record confidential staff notes, gather clarifications, and submit resolutions.",
    Icon: FolderCheckIcon,
    badgeClass: "border-teal-200 bg-teal-50 text-teal-800",
    iconBgClass: "bg-teal-600 text-white",
  },
  {
    role: "HOD",
    label: "HOD",
    subtitle: "Department Head",
    summary:
      "Triage department cases, assign or reassign Faculty handlers, adjust priorities, forward cases, and track analytics.",
    Icon: BuildingIcon,
    badgeClass: "border-indigo-200 bg-indigo-50 text-indigo-800",
    iconBgClass: "bg-indigo-600 text-white",
  },
  {
    role: "Director",
    label: "Director",
    subtitle: "Campus Authority",
    summary:
      "Review escalated institutional grievances across departments, resolve executive cases, and authorize final closure.",
    Icon: AwardIcon,
    badgeClass: "border-violet-200 bg-violet-50 text-violet-800",
    iconBgClass: "bg-violet-600 text-white",
  },
  {
    role: "Institutional Management",
    label: "Campus Management",
    subtitle: "Governance & Policy",
    summary:
      "Configure SLA & escalation rules, approve privileged roles, review audit logs, and inspect anonymized reports.",
    Icon: SlidersIcon,
    badgeClass: "border-slate-200 bg-slate-100 text-slate-800",
    iconBgClass: "bg-slate-800 text-white",
  },
];

export default async function HomePage() {
  let redirectTarget: string | null = null;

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
        // Non-production dev/build without configured Supabase renders landing UI
      } else {
        throw error;
      }
    }
  }

  if (redirectTarget) {
    redirect(redirectTarget);
  }

  return (
    <div id="top" className="min-h-screen bg-white text-slate-900">
      {/* Sticky Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-sm shadow-blue-600/25"
            >
              <ShieldCheckIcon className="h-5 w-5" />
            </span>
            <div className="leading-tight">
              <span className="font-display block text-base font-extrabold tracking-tight text-slate-900">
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
            <a href="#top" className="transition-colors hover:text-blue-600">
              Home
            </a>
            <a
              href="#how-it-works"
              className="transition-colors hover:text-blue-600"
            >
              How It Works
            </a>
            <a
              href="#features"
              className="transition-colors hover:text-blue-600"
            >
              Features
            </a>
            <a href="#about" className="transition-colors hover:text-blue-600">
              About
            </a>
            <a
              href="#contact"
              className="transition-colors hover:text-blue-600"
            >
              Contact
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            <PublicLandingMobileNav />
            <Link
              href="/login"
              className="hidden rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:border-blue-200 hover:bg-blue-50/50 hover:text-blue-700 sm:inline-flex"
            >
              Login
            </Link>
            <Link
              href="/register"
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white shadow-sm shadow-blue-600/20 transition-all duration-150 hover:-translate-y-0.5 hover:bg-blue-700 hover:shadow-md sm:px-4 sm:text-sm"
            >
              <span>Get Started</span>
              <ArrowRightIcon className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1}>
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b border-blue-100/80 bg-gradient-to-b from-[#f4f8ff] via-white to-[#f8fbff]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-24 top-0 h-80 w-80 rounded-full bg-blue-200/35 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-indigo-200/30 blur-3xl"
          />

          <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-12 lg:gap-10 lg:px-8 lg:py-24">
            <div className="cp-page-enter lg:col-span-6">
              <span className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50/90 px-3.5 py-1 text-xs font-semibold text-blue-700 shadow-2xs">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full bg-blue-600"
                />
                A Smarter Way to Resolve Campus Issues
              </span>

              <h1 className="font-display mt-5 text-4xl font-extrabold tracking-tight text-slate-950 sm:text-5xl lg:text-[3.35rem] lg:leading-[1.08]">
                Your Campus.
                <span className="block bg-gradient-to-r from-blue-600 via-blue-700 to-indigo-600 bg-clip-text text-transparent">
                  Your Voice.
                </span>
                <span className="block bg-gradient-to-r from-blue-600 via-blue-700 to-indigo-600 bg-clip-text text-transparent">
                  Your Resolution.
                </span>
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
                Connect students, faculty, department heads, executive
                authorities, and campus administration inside one accountable
                digital grievance resolution workflow with SLA accountability
                and immutable records.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <Link
                  href="/login"
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-md shadow-blue-600/20 transition-all duration-150 hover:-translate-y-0.5 hover:bg-blue-700 hover:shadow-lg"
                >
                  <span>Submit a Complaint</span>
                  <ArrowRightIcon className="h-4 w-4" />
                </Link>
                <a
                  href="#how-it-works"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 shadow-2xs transition-colors hover:border-blue-300 hover:bg-blue-50/40 hover:text-blue-700"
                >
                  <span>Explore How It Works</span>
                </a>
              </div>

              <div className="mt-7 inline-flex flex-wrap items-center gap-3 rounded-2xl border border-blue-100 bg-white/95 px-4 py-2.5 text-xs shadow-sm">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <ClockIcon className="h-4 w-4" />
                </span>
                <div>
                  <p className="font-semibold text-slate-900">
                    Average Resolution Time: 3.2 Days
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Illustrative campus benchmark · Business-hours SLA tracked
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <HeroDashboardPreview />
            </div>
          </div>
        </section>

        {/* Trust & Metrics Strip */}
        <section
          id="about"
          className="border-b border-slate-200/80 bg-[#f8fbff] py-16 lg:py-20"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-bold uppercase tracking-wider text-blue-700">
                Institutional Reliability
              </p>
              <h2 className="font-display mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                Trusted by Students &amp; Institutions
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600 sm:text-base">
                Built around verifiable institutional roles, transparent SLA
                monitoring, and strict data isolation.
              </p>
            </div>

            {/* 4 Metrics */}
            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {IMPACT_METRICS.map((metric) => (
                <div
                  key={metric.label}
                  className="rounded-2xl border border-blue-100 bg-white p-6 text-center shadow-xs transition-all hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md"
                >
                  <p className="font-display text-3xl font-extrabold text-blue-600">
                    {metric.value}
                  </p>
                  <p className="mt-1 text-sm font-bold text-slate-900">
                    {metric.label}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">{metric.detail}</p>
                </div>
              ))}
            </div>

            {/* 4 Benefit Cards */}
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {CORE_BENEFITS.map((benefit) => {
                const Icon = benefit.Icon;
                return (
                  <div
                    key={benefit.title}
                    className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs"
                  >
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                      <Icon className="h-5 w-5" />
                    </span>
                    <h3 className="font-display mt-3.5 text-sm font-bold text-slate-900">
                      {benefit.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                      {benefit.detail}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section
          id="how-it-works"
          className="bg-white py-16 lg:py-20"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-bold uppercase tracking-wider text-blue-700">
                Simple 4-Step Resolution Flow
              </p>
              <h2 className="font-display mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                How Campus Plus Works
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600 sm:text-base">
                Every grievance moves through clear, auditable institutional
                stages with full visibility for complainants and handlers.
              </p>
            </div>

            <div className="relative mt-12">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-12 right-12 top-11 hidden border-t-2 border-dashed border-blue-200 lg:block"
              />
              <div className="relative grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {HOW_IT_WORKS_STEPS.map((item) => {
                  const Icon = item.Icon;
                  return (
                    <article
                      key={item.step}
                      className="relative flex flex-col rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs transition-all hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-sm shadow-blue-600/20">
                          <Icon className="h-5 w-5" />
                        </span>
                        <span className="rounded-full border border-blue-100 bg-blue-50 px-2.5 py-0.5 font-mono text-xs font-bold text-blue-700">
                          Step {item.step}
                        </span>
                      </div>
                      <h3 className="font-display mt-4 text-base font-bold text-slate-900">
                        {item.step}. {item.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-slate-600">
                        {item.description}
                      </p>
                    </article>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Features 6-Card Grid */}
        <section
          id="features"
          className="border-t border-slate-200/80 bg-[#f4f7fe] py-16 lg:py-20"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-bold uppercase tracking-wider text-blue-700">
                Platform Capabilities
              </p>
              <h2 className="font-display mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                Everything Needed for Accountable Resolution
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600 sm:text-base">
                Purpose-built tooling with database-enforced RLS boundaries and
                zero tolerance for unauthorized privilege changes.
              </p>
            </div>

            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {PLATFORM_FEATURES.map((feat) => {
                const Icon = feat.Icon;
                return (
                  <article
                    key={feat.title}
                    className="rounded-2xl border border-blue-100/90 bg-white p-6 shadow-xs transition-all hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md"
                  >
                    <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-100">
                      <Icon className="h-5 w-5" />
                    </span>
                    <h3 className="font-display mt-4 text-base font-bold text-slate-900">
                      {feat.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">
                      {feat.description}
                    </p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* Designed for Every Role on Campus */}
        <section
          id="workspaces"
          className="border-t border-slate-200/80 bg-white py-16 lg:py-20"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-2xl">
                <p className="text-xs font-bold uppercase tracking-wider text-blue-700">
                  Five Role Portals
                </p>
                <h2 className="font-display mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                  Designed for Every Role on Campus
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 sm:text-base">
                  Select any role below to create an account or sign straight into
                  your institutional workspace.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <Link
                  href="/register"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700"
                >
                  <span>Create Account</span>
                  <ArrowRightIcon className="h-4 w-4" />
                </Link>
              </div>
            </div>

            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
              {CAMPUS_ROLES_SHOWCASE.map((item) => {
                const Icon = item.Icon;
                const registerHref = `/register?role=${encodeURIComponent(item.role)}`;
                const loginHref = `/login?role=${encodeURIComponent(item.role)}`;
                return (
                  <article
                    key={item.role}
                    className="group flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-slate-50/70 p-5 shadow-2xs transition-all hover:-translate-y-0.5 hover:border-blue-300 hover:bg-white hover:shadow-lg"
                  >
                    <Link href={registerHref} className="block focus:outline-none">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex h-10 w-10 items-center justify-center rounded-xl shadow-xs ${item.iconBgClass}`}
                        >
                          <Icon className="h-5 w-5" />
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${item.badgeClass}`}
                        >
                          {item.subtitle}
                        </span>
                      </div>
                      <h3 className="font-display mt-4 text-base font-bold text-slate-900 group-hover:text-blue-700">
                        {item.label}
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                        {item.summary}
                      </p>
                    </Link>

                    <div className="mt-5 flex items-center justify-between gap-2 border-t border-slate-200/80 pt-3 text-xs font-semibold">
                      <Link
                        href={registerHref}
                        className="text-blue-600 hover:text-blue-800 hover:underline"
                      >
                        Register
                      </Link>
                      <Link
                        href={loginHref}
                        className="inline-flex items-center gap-1 text-slate-700 hover:text-blue-700"
                      >
                        <span>Sign In</span>
                        <ArrowRightIcon className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Dark Navy Footer */}
      <footer
        id="contact"
        className="border-t border-slate-800 bg-[#0b1222] text-slate-300"
      >
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white"
                >
                  <ShieldCheckIcon className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-display text-base font-bold text-white">
                    Campus Plus
                  </p>
                  <p className="text-xs text-slate-400">
                    R. C. Patel Institute of Technology, Shirpur
                  </p>
                </div>
              </div>
              <p className="mt-3 max-w-xs text-xs leading-relaxed text-slate-400">
                Institutional complaint &amp; grievance resolution platform with
                role-scoped security, SLA tracking, and immutable audit trails.
              </p>
            </div>

            <div className="lg:col-span-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                Quick Links
              </h3>
              <ul className="mt-3 space-y-2 text-xs">
                <li>
                  <a href="#top" className="hover:text-white">
                    Home
                  </a>
                </li>
                <li>
                  <a href="#how-it-works" className="hover:text-white">
                    How It Works
                  </a>
                </li>
                <li>
                  <a href="#features" className="hover:text-white">
                    Features
                  </a>
                </li>
                <li>
                  <a href="#workspaces" className="hover:text-white">
                    Campus Roles
                  </a>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                Resources
              </h3>
              <ul className="mt-3 space-y-2 text-xs">
                <li>
                  <Link href="/login" className="hover:text-white">
                    Portal Login
                  </Link>
                </li>
                <li>
                  <Link href="/register" className="hover:text-white">
                    Create Account
                  </Link>
                </li>
                <li>
                  <Link href="/help" className="hover:text-white">
                    Help &amp; FAQ
                  </Link>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                Legal
              </h3>
              <ul className="mt-3 space-y-2 text-xs">
                <li>
                  <Link href="/privacy" className="hover:text-white">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link href="/terms" className="hover:text-white">
                    Terms of Service
                  </Link>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                Contact Us
              </h3>
              <ul className="mt-3 space-y-2 text-xs text-slate-400">
                <li className="flex items-start gap-2">
                  <MailIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-400" />
                  <span>grievance-desk@rcpit.ac.in</span>
                </li>
                <li className="flex items-start gap-2">
                  <UsersIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-400" />
                  <span>Student &amp; Staff Helpdesk · Mon–Sat</span>
                </li>
                <li className="flex items-start gap-2">
                  <LockIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-400" />
                  <span>Shirpur, Maharashtra</span>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-slate-800 pt-6 text-xs text-slate-400 sm:flex-row sm:items-center">
            <p>
              &copy; {new Date().getFullYear()} Campus Plus &middot; R. C. Patel
              Institute of Technology, Shirpur. All rights reserved.
            </p>
            <p className="font-mono text-[11px] text-slate-500">
              RLS-Enforced · Audit Verified
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
