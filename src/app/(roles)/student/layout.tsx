import type { ReactNode } from "react";
import { AppShell } from "@/presentation";
import { requireRoleAccess } from "../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function StudentLayout({
  children,
}: {
  readonly children: ReactNode;
}) {
  const { actor } = await requireRoleAccess("Student");

  return (
    <AppShell
      role={actor.role}
      userFullName={actor.fullName}
      departmentLabel={actor.departmentId ? "Assigned Dept" : null}
      notificationsHref="/student/notifications"
      navItems={[
        { href: "/student", label: "Overview" },
        { href: "/student/submit", label: "Submit Complaint" },
        { href: "/student/complaints", label: "My Complaints" },
        { href: "/student/notifications", label: "Notifications" },
      ]}
    >
      {children}
    </AppShell>
  );
}
