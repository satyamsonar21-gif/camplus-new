import type { CampusRole, ComplaintStatus } from "@/shared/domain";
import type { PortalNavIconKey } from "../components/Icons";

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
  "Institutional Management": "Campus Management",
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

export const FRIENDLY_STATUS_LABELS: Record<ComplaintStatus, string> = {
  Submitted: "Submitted",
  "Under review": "Under Review",
  Assigned: "Assigned",
  "In progress": "In Progress",
  "Awaiting information": "Awaiting Response",
  Forwarded: "Forwarded",
  Escalated: "Escalated",
  Resolved: "Resolved",
  Closed: "Closed",
};

export function getStatusLabel(status: ComplaintStatus): string {
  return STATUS_LABELS[status];
}

export function getFriendlyStatusLabel(status: ComplaintStatus): string {
  return FRIENDLY_STATUS_LABELS[status] ?? status;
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

const DETERMINISTIC_SHORT_DATE = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "short",
  day: "2-digit",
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

export function formatShortDate(isoString: string | null | undefined): string {
  if (!isoString) return "—";
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return isoString;
  return DETERMINISTIC_SHORT_DATE.format(parsed).replace(
    /[\u00a0\u202f\s]+/g,
    " "
  );
}

export interface RolePortalNavItem {
  readonly href: string;
  readonly label: string;
  readonly icon: PortalNavIconKey;
  readonly badge?: number;
  readonly badgeTone?: "red" | "blue" | "emerald" | "amber";
}

export interface RoleNavBadgeCounts {
  readonly unreadNotifications?: number;
  readonly newAssignments?: number;
  readonly underInvestigation?: number;
  readonly awaitingResponse?: number;
  readonly incoming?: number;
  readonly escalated?: number;
}

export function getRoleNavItems(
  role: CampusRole,
  counts: RoleNavBadgeCounts = {}
): readonly RolePortalNavItem[] {
  const notifBadge =
    counts.unreadNotifications && counts.unreadNotifications > 0
      ? counts.unreadNotifications
      : undefined;

  switch (role) {
    case "Student":
      return [
        { href: "/student", label: "Dashboard", icon: "overview" },
        {
          href: "/student/complaints",
          label: "My Complaints",
          icon: "complaints",
        },
        {
          href: "/student/submit",
          label: "Submit Complaint",
          icon: "submit",
        },
        {
          href: "/student/notifications",
          label: "Notifications",
          icon: "notifications",
          badge: notifBadge,
          badgeTone: "red",
        },
        { href: "/student/profile", label: "Profile", icon: "profile" },
        {
          href: "/student/knowledge-base",
          label: "Knowledge Base",
          icon: "knowledge-base",
        },
        { href: "/student/faq", label: "FAQ", icon: "faq" },
        { href: "/student/settings", label: "Settings", icon: "settings" },
      ];
    case "Faculty":
      return [
        { href: "/faculty", label: "Dashboard", icon: "overview" },
        {
          href: "/faculty/complaints",
          label: "Assigned Complaints",
          icon: "complaints",
        },
        {
          href: "/faculty/complaints?status=Assigned",
          label: "New Assignments",
          icon: "assign",
          badge:
            counts.newAssignments && counts.newAssignments > 0
              ? counts.newAssignments
              : undefined,
          badgeTone: "blue",
        },
        {
          href: "/faculty/complaints?status=In+progress",
          label: "Under Investigation",
          icon: "workload",
          badge:
            counts.underInvestigation && counts.underInvestigation > 0
              ? counts.underInvestigation
              : undefined,
          badgeTone: "blue",
        },
        {
          href: "/faculty/complaints?status=Awaiting+information",
          label: "Awaiting Response",
          icon: "sla",
          badge:
            counts.awaitingResponse && counts.awaitingResponse > 0
              ? counts.awaitingResponse
              : undefined,
          badgeTone: "amber",
        },
        {
          href: "/faculty/complaints?status=Resolved",
          label: "Resolved",
          icon: "analytics",
        },
        {
          href: "/faculty/complaints?scope=all",
          label: "All Complaints",
          icon: "departments",
        },
        { href: "/faculty/notes", label: "My Notes", icon: "notes" },
        {
          href: "/faculty/notifications",
          label: "Notifications",
          icon: "notifications",
          badge: notifBadge,
          badgeTone: "red",
        },
        { href: "/faculty/profile", label: "Profile", icon: "profile" },
        { href: "/faculty/settings", label: "Settings", icon: "settings" },
      ];
    case "HOD":
      return [
        { href: "/hod", label: "Dashboard", icon: "overview" },
        {
          href: "/hod/complaints?status=Submitted",
          label: "Incoming Complaints",
          icon: "complaints",
          badge:
            counts.incoming && counts.incoming > 0
              ? counts.incoming
              : undefined,
          badgeTone: "red",
        },
        {
          href: "/hod/complaints",
          label: "All Department Complaints",
          icon: "departments",
        },
        {
          href: "/hod/assign",
          label: "Assign to Faculty",
          icon: "assign",
        },
        {
          href: "/hod/workload",
          label: "Faculty Workload",
          icon: "workload",
        },
        {
          href: "/hod/complaints?status=Under+review",
          label: "Under Review",
          icon: "sla",
        },
        {
          href: "/hod/complaints?status=Escalated",
          label: "Escalated",
          icon: "escalated",
          badge:
            counts.escalated && counts.escalated > 0
              ? counts.escalated
              : undefined,
          badgeTone: "red",
        },
        {
          href: "/hod/analytics",
          label: "Reports & Analytics",
          icon: "analytics",
        },
        {
          href: "/hod/notifications",
          label: "Notifications",
          icon: "notifications",
          badge: notifBadge,
          badgeTone: "red",
        },
        { href: "/hod/profile", label: "Profile", icon: "profile" },
        { href: "/hod/settings", label: "Settings", icon: "settings" },
      ];
    case "Director":
      return [
        { href: "/director", label: "Dashboard", icon: "overview" },
        {
          href: "/director/complaints?status=Escalated",
          label: "Escalated Complaints",
          icon: "escalated",
          badge:
            counts.escalated && counts.escalated > 0
              ? counts.escalated
              : undefined,
          badgeTone: "red",
        },
        {
          href: "/director/departments",
          label: "All Departments",
          icon: "departments",
        },
        {
          href: "/director/overview",
          label: "Institution Overview",
          icon: "workload",
        },
        {
          href: "/director/analytics",
          label: "Performance Analytics",
          icon: "analytics",
        },
        {
          href: "/director/complaints?priority=Critical",
          label: "Critical Issues",
          icon: "complaints",
        },
        {
          href: "/director/reports",
          label: "Reports",
          icon: "notes",
        },
        {
          href: "/director/notifications",
          label: "Notifications",
          icon: "notifications",
          badge: notifBadge,
          badgeTone: "red",
        },
        { href: "/director/profile", label: "Profile", icon: "profile" },
        { href: "/director/settings", label: "Settings", icon: "settings" },
      ];
    case "Institutional Management":
      return [
        { href: "/management", label: "Dashboard", icon: "overview" },
        {
          href: "/management/overview",
          label: "Institution Overview",
          icon: "workload",
        },
        {
          href: "/management/departments",
          label: "Departments",
          icon: "departments",
        },
        {
          href: "/management/categories",
          label: "Category Analysis",
          icon: "categories",
        },
        {
          href: "/management/sla",
          label: "SLA Compliance",
          icon: "sla",
        },
        {
          href: "/management/reports",
          label: "Reports & Export",
          icon: "analytics",
        },
        {
          href: "/management/audit-logs",
          label: "Audit Logs",
          icon: "audit-logs",
        },
        {
          href: "/management/roles",
          label: "User Management",
          icon: "roles",
        },
        {
          href: "/management/notifications",
          label: "Notifications",
          icon: "notifications",
          badge: notifBadge,
          badgeTone: "red",
        },
        { href: "/management/profile", label: "Profile", icon: "profile" },
        { href: "/management/settings", label: "Settings", icon: "settings" },
      ];
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
