import type { ReactNode } from "react";
import { AppShell, getRoleNavItems } from "@/presentation";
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
      navItems={getRoleNavItems(actor.role)}
    >
      {children}
    </AppShell>
  );
}
