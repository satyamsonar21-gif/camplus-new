import type { ReactNode } from "react";
import { AppShell, getRoleNavItems } from "@/presentation";
import {
  getCachedActiveTaxonomy,
  getCachedMyNotifications,
  requireRoleAccess,
} from "../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function StudentLayout({
  children,
}: {
  readonly children: ReactNode;
}) {
  const { actor, container } = await requireRoleAccess("Student");

  const [notifs, taxonomy] = await Promise.all([
    getCachedMyNotifications(container, actor, 20),
    actor.departmentId
      ? getCachedActiveTaxonomy(container, actor)
      : Promise.resolve(null),
  ]);

  const unreadNotifications = notifs.items.filter((n) => !n.readAt).length;
  const deptName = taxonomy?.departments.find(
    (d) => d.id === actor.departmentId
  )?.name;

  return (
    <AppShell
      role={actor.role}
      userFullName={actor.fullName}
      departmentLabel={deptName ?? null}
      notificationsHref="/student/notifications"
      navItems={getRoleNavItems(actor.role, { unreadNotifications }) ?? []}
    >
      {children}
    </AppShell>
  );
}
