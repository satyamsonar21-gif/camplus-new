"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export interface BreadcrumbsProps {
  readonly customLabels?: Readonly<Record<string, string>>;
  readonly className?: string;
}

const PORTAL_ROOTS = new Set([
  "/",
  "/login",
  "/student",
  "/faculty",
  "/hod",
  "/director",
  "/management",
]);

const SEGMENT_LABELS: Readonly<Record<string, string>> = {
  student: "Student Overview",
  faculty: "Assigned Queue",
  hod: "Department Queue",
  director: "Director Oversight",
  management: "Governance Overview",
  complaints: "Complaints",
  submit: "Submit Complaint",
  notifications: "Notifications",
  analytics: "Analytics",
  "reference-data": "Reference Data & Policies",
  roles: "Role Provisioning",
  reports: "Aggregate Reports",
  "audit-logs": "Admin Audit Logs",
  profile: "Profile & Settings",
  faq: "Help & FAQ",
  help: "Help & Support",
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function formatSegmentLabel(
  segment: string,
  customLabels?: Readonly<Record<string, string>>
): string {
  if (customLabels?.[segment]) {
    return customLabels[segment];
  }
  if (SEGMENT_LABELS[segment]) {
    return SEGMENT_LABELS[segment];
  }
  if (UUID_REGEX.test(segment)) {
    return "Case Detail";
  }
  return segment.replace(/-/g, " ");
}

/**
 * Workspace breadcrumbs displayed automatically on nested portal routes.
 * Hidden on role overview root routes to preserve uncluttered dashboards.
 */
export function Breadcrumbs({
  customLabels,
  className = "",
}: BreadcrumbsProps) {
  const pathname = usePathname();

  if (!pathname || PORTAL_ROOTS.has(pathname)) {
    return null;
  }

  const segments = pathname.split("/").filter(Boolean);
  if (segments.length <= 1 && segments[0] !== "profile") {
    return null;
  }

  return (
    <nav
      aria-label="Breadcrumb"
      className={`mb-4 flex min-w-0 items-center text-xs text-slate-600 ${className}`}
    >
      <ol className="flex min-w-0 flex-wrap items-center gap-1.5">
        {segments.map((segment, index) => {
          const isLast = index === segments.length - 1;
          const href = `/${segments.slice(0, index + 1).join("/")}`;
          const label = formatSegmentLabel(segment, customLabels);
          const isComplaintsIntermediate =
            segment === "complaints" &&
            !isLast &&
            segments[0] !== "student";

          return (
            <li key={href} className="inline-flex min-w-0 items-center gap-1.5">
              {index > 0 ? (
                <span aria-hidden="true" className="text-slate-400">
                  /
                </span>
              ) : null}
              {isLast ? (
                <span
                  aria-current="page"
                  title={label}
                  className="max-w-[200px] truncate font-semibold text-slate-900"
                >
                  {label}
                </span>
              ) : isComplaintsIntermediate ? (
                <Link
                  href={`/${segments[0]}`}
                  className="max-w-[160px] truncate transition-colors hover:text-indigo-900 hover:underline"
                >
                  {label}
                </Link>
              ) : (
                <Link
                  href={href}
                  className="max-w-[160px] truncate transition-colors hover:text-indigo-900 hover:underline"
                >
                  {label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
