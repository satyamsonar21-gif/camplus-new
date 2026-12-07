import Link from "next/link";
import { redirect } from "next/navigation";
import { ApplicationError } from "@/shared/application";
import { isProductionEnvironment } from "@/shared/config/env";
import { DomainError } from "@/shared/domain";
import { createRequestContainer } from "@/shared/infrastructure/composition";
import { hasSupabaseAuthSessionCookie } from "./_lib/session-cookie";
import {
  ArrowRightIcon,
  AwardIcon,
  BarChartIcon,
  BuildingIcon,
  CheckCircleIcon,
  FileTextIcon,
  FolderCheckIcon,
  GraduationCapIcon,
  HelpCircleIcon,
  LockIcon,
  MailIcon,
  PublicLandingMobileNav,
  SearchIcon,
  ShieldCheckIcon,
  TrendingUpIcon,
  UsersIcon,
  getRoleHomePath,
} from "@/presentation";

export const dynamic = "force-dynamic";

const HOW_IT_WORKS_STEPS = [
  {
    step: "Step 01",
    title: "Submit Your Case",
    description:
      "File academic, infrastructure, hostel, or administrative grievances with category tags and supporting documents.",
    icon: "submit" as const,
  },
  {
    step: "Step 02",
    title: "Department Review",
    description:
      "Your complaint routes directly to your department faculty and Head of Department with full student & case context.",
    icon: "review" as const,
  },
  {
    step: "Step 03",
    title: "Investigation",
    description:
      "Reviewers document actions, post confidential coordination notes, or escalate unresolved cases up the governance chain.",
    icon: "investigate" as const,
  },
  {
    step: "Step 04",
    title: "Final Resolution",
    description:
      "Receive transparent Action Taken outcomes, evidence updates, and verified status closure in your portal timeline.",
    icon: "resolve" as const,
  },
];

const ROLE_FEATURES = [
  {
    title: "Student & Faculty Portal",
    description:
      "Submit structured complaints, attach evidence files, monitor live progress, and read official Action Taken outcomes.",
    badgeClass: "bg-sky-50 text-sky-700 border-sky-100",
    href: "/register?role=Student",
    cta: "Student Access",
    icon: "portal" as const,
  },
  {
    title: "Department & HOD Review",
    description:
      "Coordinate departmental queues, review full student details, assign reviewers, and escalate complex matters to the Director.",
    badgeClass: "bg-teal-50 text-teal-700 border-teal-100",
    href: "/register?role=HOD",
    cta: "HOD Portal",
    icon: "hod" as const,
  },
  {
    title: "Director & Management Oversight",
    description:
      "Track campus-wide SLA health, escalated disputes, department analytics, and institutional role approvals in real time.",
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-100",
    href: "/register?role=Director",
    cta: "Leadership View",
    icon: "leadership" as const,
  },
  {
    title: "Secure & Verified Platform",
    description:
      "Built with strict role isolation, protected internal review notes, verified RCPIT onboarding, and tamper-evident audit logs.",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-100",
    href: "/login",
    cta: "Sign In Safely",
    icon: "security" as const,
  },
];

function StepIcon({ kind }: { kind: "submit" | "review" | "investigate" | "resolve" }) {
  if (kind === "submit") return <FileTextIcon className="h-5 w-5" />;
  if (kind === "review") return <FolderCheckIcon className="h-5 w-5" />;
  if (kind === "investigate") return <SearchIcon className="h-5 w-5" />;
  return <CheckCircleIcon className="h-5 w-5" />;
}

function FeatureCardIcon({
  kind,
}: {
  kind: "portal" | "hod" | "leadership" | "security";
}) {
  if (kind === "portal") return <GraduationCapIcon className="h-5 w-5" />;
  if (kind === "hod") return <BuildingIcon className="h-5 w-5" />;
  if (kind === "leadership") return <BarChartIcon className="h-5 w-5" />;
  return <LockIcon className="h-5 w-5" />;
}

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
    <div id="top" className="min-h-screen bg-[#f3f5f8] text-slate-900">
      {/* Sticky Frosted Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link
            href="#top"
            className="flex shrink-0 items-center gap-2.5 focus:outline-none"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0f2d5c] text-white shadow-sm">
              <ShieldCheckIcon className="h-5 w-5" />
            </span>
            <span className="flex flex-col leading-tight">
              <span className="text-base font-extrabold tracking-tight text-[#0f2d5c]">
                Campus Plus
              </span>
              <span className="hidden text-[10px] font-semibold uppercase tracking-wider text-slate-500 sm:block">
                RCPIT Shirpur
              </span>
            </span>
          </Link>

          <nav
            aria-label="Primary"
            className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex"
          >
            <a
              href="#top"
              className="transition-colors hover:text-[#0f2d5c]"
            >
              Home
            </a>
            <a
              href="#features"
              className="transition-colors hover:text-[#0f2d5c]"
            >
              Features
            </a>
            <a
              href="#campus"
              className="transition-colors hover:text-[#0f2d5c]"
            >
              Our Campus
            </a>
            <a
              href="#about"
              className="transition-colors hover:text-[#0f2d5c]"
            >
              About RCPIT
            </a>
            <a
              href="#contact"
              className="transition-colors hover:text-[#0f2d5c]"
            >
              Contact
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <div className="hidden items-center gap-2.5 md:flex">
              <Link
                href="/login"
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-[#0f2d5c] transition-colors hover:bg-slate-50"
              >
                Login
              </Link>
              <Link
                href="/register"
                className="rounded-lg bg-[#0f2d5c] px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#173d7a]"
              >
                Get Started
              </Link>
            </div>
            <PublicLandingMobileNav />
          </div>
        </div>
      </header>

      <main>
        {/* Full-Width Photo Hero */}
        <section
          id="campus"
          className="relative min-h-[520px] overflow-hidden bg-[#0f2d5c] lg:min-h-[590px]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/rcpit-campus-hero.png"
            alt="R. C. Patel Institute of Technology, Shirpur main academic building and front lawn"
            fetchPriority="high"
            className="absolute inset-0 h-full w-full object-cover object-center"
          />

          {/* Directional Gradient Scrim for crisp foreground typography */}
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950/80 via-slate-900/50 to-slate-900/20" />
          <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-slate-950/35 to-transparent" />

          <div className="relative z-10 mx-auto flex min-h-[520px] max-w-6xl flex-col justify-between px-4 pb-16 pt-12 sm:px-6 sm:pt-16 lg:min-h-[590px] lg:px-8 lg:pb-20 lg:pt-20">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-slate-950/35 px-3.5 py-1.5 text-xs font-semibold text-sky-100 backdrop-blur-md">
                <ShieldCheckIcon className="h-3.5 w-3.5 text-sky-300" />
                <span>R. C. Patel Institute of Technology, Shirpur</span>
              </div>

              <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-[3.5rem] lg:leading-[1.08]">
                <span className="block">Your Campus.</span>
                <span className="block">Your Voice.</span>
                <span className="block text-sky-200">Your Resolution.</span>
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-100 sm:text-lg">
                The official digital mediation and campus grievance platform of R. C.
                Patel Institute of Technology, Shirpur.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <Link
                  href="/login"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#165b59] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-slate-950/30 transition-all hover:bg-[#114a48] focus:outline-none focus:ring-2 focus:ring-emerald-300"
                >
                  <span>Submit a Complaint</span>
                  <ArrowRightIcon className="h-4 w-4" />
                </Link>
                <a
                  href="#how-it-works"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/40 bg-white/15 px-6 py-3 text-sm font-semibold text-white backdrop-blur-md transition-all hover:bg-white/25"
                >
                  <span>See How It Works</span>
                </a>
              </div>
            </div>

            {/* Bottom-Right Floating Resolution Metric Pill */}
            <div className="mt-8 flex justify-start sm:justify-end">
              <div className="inline-flex items-center gap-4 rounded-2xl border border-white/60 bg-white/95 px-5 py-3.5 shadow-xl shadow-slate-950/20 backdrop-blur-md">
                <div>
                  <p className="text-2xl font-extrabold tracking-tight text-[#0f2d5c]">
                    3.2 Days
                  </p>
                  <p className="text-xs font-medium text-slate-500">
                    Avg. Resolution
                  </p>
                </div>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 80 34"
                  className="h-9 w-20 shrink-0"
                  fill="none"
                >
                  <defs>
                    <linearGradient id="sparkFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.28" />
                      <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M4 26 L18 22 L31 24 L46 14 L58 17 L74 6 L74 32 L4 32 Z"
                    fill="url(#sparkFill)"
                  />
                  <path
                    d="M4 26 L18 22 L31 24 L46 14 L58 17 L74 6"
                    stroke="#0284c7"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <circle cx="74" cy="6" r="3.5" fill="#165b59" />
                </svg>
              </div>
            </div>
          </div>
        </section>

        {/* Overlapping Stats Bar (#about) */}
        <section id="about" className="relative z-20 -mt-9 px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-6xl rounded-2xl border border-slate-200/80 bg-white/95 px-6 py-5 shadow-xl shadow-slate-900/10 backdrop-blur-md sm:px-8 sm:py-6">
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4 lg:items-center lg:gap-0 lg:divide-x lg:divide-slate-200/80">
              <div className="flex items-center gap-3.5 lg:pr-6">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0f2d5c]/10 text-[#0f2d5c]">
                  <ShieldCheckIcon className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-bold text-[#0f2d5c]">
                    Trusted &amp; Loved
                  </p>
                  <p className="text-xs text-slate-500">
                    Official RCPIT Shirpur Portal
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3.5 lg:px-6">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
                  <UsersIcon className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-2xl font-extrabold leading-none text-[#0f2d5c]">
                    1,500+
                  </p>
                  <p className="mt-1 text-xs font-medium text-slate-500">
                    Active Users
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3.5 lg:px-6">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <TrendingUpIcon className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-2xl font-extrabold leading-none text-[#0f2d5c]">
                    350+
                  </p>
                  <p className="mt-1 text-xs font-medium text-slate-500">
                    Resolved Cases
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3.5 lg:pl-6">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                  <AwardIcon className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-2xl font-extrabold leading-none text-[#0f2d5c]">
                    98%
                  </p>
                  <p className="mt-1 text-xs font-medium text-slate-500">
                    Satisfaction
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works (4-Card Process Grid) */}
        <section id="how-it-works" className="bg-[#f3f5f8] pb-14 pt-16 sm:pt-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="text-3xl font-extrabold tracking-tight text-[#0f2d5c] sm:text-4xl">
                How It Works
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
                Every grievance follows an accountable Student to Faculty, HOD, and
                Director escalation workflow.
              </p>
            </div>

            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {HOW_IT_WORKS_STEPS.map((item) => (
                <div
                  key={item.step}
                  className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-100 bg-amber-50 text-amber-600">
                      <StepIcon kind={item.icon} />
                    </span>
                    <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold tracking-wide text-amber-700">
                      {item.step}
                    </span>
                  </div>
                  <h3 className="mt-5 text-base font-bold text-[#0f2d5c]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Designed for Every Role / Features */}
        <section id="features" className="bg-[#f3f5f8] pb-20 pt-6">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col justify-between gap-4 border-t border-slate-200/80 pt-14 md:flex-row md:items-end">
              <div className="max-w-2xl">
                <h2 className="text-3xl font-extrabold tracking-tight text-[#0f2d5c] sm:text-4xl">
                  Designed for Every Role
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
                  Role-specific portals engineered to route campus complaints
                  securely across students, academic departments, and leadership.
                </p>
              </div>
              <span className="inline-flex w-fit items-center rounded-full border border-slate-200 bg-white px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-[#0f2d5c] shadow-sm">
                Features
              </span>
            </div>

            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {ROLE_FEATURES.map((card) => (
                <div
                  key={card.title}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div>
                    <span
                      className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border ${card.badgeClass}`}
                    >
                      <FeatureCardIcon kind={card.icon} />
                    </span>
                    <h3 className="mt-5 text-base font-bold text-[#0f2d5c]">
                      {card.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">
                      {card.description}
                    </p>
                  </div>
                  <Link
                    href={card.href}
                    className="mt-5 inline-flex items-center gap-1.5 text-xs font-bold text-[#165b59] transition-colors hover:text-[#0f2d5c]"
                  >
                    <span>{card.cta}</span>
                    <ArrowRightIcon className="h-3.5 w-3.5" />
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Deep Navy Footer */}
      <footer id="contact" className="bg-[#0f2d5c] text-white">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="grid gap-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-sky-200">
                  <ShieldCheckIcon className="h-5 w-5" />
                </span>
                <span className="text-lg font-extrabold tracking-tight text-white">
                  Campus Plus
                </span>
              </div>
              <p className="mt-4 text-base font-bold text-white">
                R. C. Patel Institute of Technology, Shirpur
              </p>
              <p className="mt-2 max-w-sm text-sm leading-relaxed text-slate-300">
                An Autonomous Institute · Karwand Naka, Shirpur, Dist. Dhule,
                Maharashtra 425405
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                <a
                  href="mailto:campusplus@rcpit.ac.in"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-sky-100 transition-colors hover:bg-white/20"
                >
                  <MailIcon className="h-3.5 w-3.5" />
                  <span>campusplus@rcpit.ac.in</span>
                </a>
                <Link
                  href="/help"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-sky-100 transition-colors hover:bg-white/20"
                >
                  <HelpCircleIcon className="h-3.5 w-3.5" />
                  <span>Help Center</span>
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-7">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-sky-200">
                  Home
                </h3>
                <ul className="mt-4 space-y-2.5 text-sm text-slate-300">
                  <li>
                    <a href="#about" className="transition-colors hover:text-white">
                      About Us
                    </a>
                  </li>
                  <li>
                    <a
                      href="#how-it-works"
                      className="transition-colors hover:text-white"
                    >
                      How It Works
                    </a>
                  </li>
                  <li>
                    <a href="#contact" className="transition-colors hover:text-white">
                      Contact
                    </a>
                  </li>
                </ul>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-sky-200">
                  Features
                </h3>
                <ul className="mt-4 space-y-2.5 text-sm text-slate-300">
                  <li>
                    <Link href="/help" className="transition-colors hover:text-white">
                      Support Center
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/privacy"
                      className="transition-colors hover:text-white"
                    >
                      Privacy Policy
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/terms"
                      className="transition-colors hover:text-white"
                    >
                      Terms of Service
                    </Link>
                  </li>
                </ul>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-sky-200">
                  Roles
                </h3>
                <ul className="mt-4 space-y-2.5 text-sm text-slate-300">
                  <li>
                    <Link
                      href="/login?role=Student"
                      className="transition-colors hover:text-white"
                    >
                      Student
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/login?role=HOD"
                      className="transition-colors hover:text-white"
                    >
                      HOD &amp; Director
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/login?role=Institutional%20Management"
                      className="transition-colors hover:text-white"
                    >
                      Management
                    </Link>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <div className="mt-12 border-t border-white/15 pt-6 text-xs text-slate-300">
            © 2026 R. C. Patel Institute of Technology (RCPIT), Shirpur. All rights
            reserved.
          </div>
        </div>
      </footer>
    </div>
  );
}
