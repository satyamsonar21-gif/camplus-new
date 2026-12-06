import type { CampusRole, ComplaintStatus } from "@/shared/domain";

export const ROLE_HOME_PATHS: Record<CampusRole, string> = {
  Student: "/student",
  Faculty: "/faculty",
  HOD: "/hod",
  Director: "/director",
  "Institutional Management": "/management",
};

export function getRoleHomePath(role: CampusRole): string {
  return ROLE_HOME_PATHS[role] ?? "/login";
}

export const ROLE_DISPLAY_NAMES: Record<CampusRole, string> = {
  Student: "Student Portal",
  Faculty: "Faculty Handler Portal",
  HOD: "Department Oversight (HOD)",
  Director: "Director Oversight",
  "Institutional Management": "Institutional Governance",
};

export function getRoleDisplayName(role: CampusRole): string {
  return ROLE_DISPLAY_NAMES[role];
}

export const STATUS_LABELS: Record<ComplaintStatus, string> = {
  Submitted: "Submitted",
  "Under review": "Under review",
  Assigned: "Assigned",
  "In progress": "In progress",
  "Awaiting information": "Awaiting information",
  Forwarded: "Forwarded",
  Escalated: "Escalated",
  Resolved: "Resolved",
  Closed: "Closed",
};

export function getStatusLabel(status: ComplaintStatus): string {
  return STATUS_LABELS[status];
}

const DETERMINISTIC_DATE_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "short",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

export function formatUtcToLocal(isoString: string | null | undefined): string {
  if (!isoString) return "—";
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return isoString;
  return DETERMINISTIC_DATE_FORMATTER.format(parsed).replace(
    /[\u00a0\u202f\s]+/g,
    " "
  );
}

export interface RolePortalNavItem {
  readonly href: string;
  readonly label: string;
  readonly icon:
    | "overview"
    | "submit"
    | "complaints"
    | "notifications"
    | "analytics"
    | "reference-data"
    | "roles"
    | "audit-logs";
}

export function getRoleNavItems(role: CampusRole): readonly RolePortalNavItem[] {
  switch (role) {
    case "Student":
      return [
        { href: "/student", label: "Overview", icon: "overview" },
        { href: "/student/submit", label: "Submit Complaint", icon: "submit" },
        {
          href: "/student/complaints",
          label: "My Complaints",
          icon: "complaints",
        },
        {
          href: "/student/notifications",
          label: "Notifications",
          icon: "notifications",
        },
      ];
    case "Faculty":
      return [{ href: "/faculty", label: "Assigned Queue", icon: "complaints" }];
    case "HOD":
      return [
        { href: "/hod", label: "Department Queue", icon: "complaints" },
        {
          href: "/hod/analytics",
          label: "Department Analytics",
          icon: "analytics",
        },
      ];
    case "Director":
      return [
        {
          href: "/director",
          label: "Institution Oversight",
          icon: "overview",
        },
        {
          href: "/director/analytics",
          label: "Institution Analytics",
          icon: "analytics",
        },
      ];
    case "Institutional Management":
      return [
        {
          href: "/management",
          label: "Governance Overview",
          icon: "overview",
        },
        {
          href: "/management/reference-data",
          label: "Reference Data & Policies",
          icon: "reference-data",
        },
        {
          href: "/management/roles",
          label: "Role Provisioning",
          icon: "roles",
        },
        {
          href: "/management/reports",
          label: "Aggregate Reports",
          icon: "analytics",
        },
        {
          href: "/management/audit-logs",
          label: "Admin Audit Logs",
          icon: "audit-logs",
        },
      ];
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
