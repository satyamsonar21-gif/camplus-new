import type { ReactNode } from "react";
import { AppShell, getRoleNavItems } from "@/presentation";
import {
  getCachedActiveTaxonomy,
  getCachedDashboardInsights,
  getCachedMyNotifications,
  requireRoleAccess,
} from "../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function HodLayout({
  children,
}: {
  readonly children: ReactNode;
}) {
  const { actor, container } = await requireRoleAccess("HOD");

  const [insights, notifs, taxonomy] = await Promise.all([
    getCachedDashboardInsights(container, actor),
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
      notificationsHref="/hod/notifications"
      navItems={
        getRoleNavItems(actor.role, {
          unreadNotifications,
          incoming: insights.operational.incoming,
          escalated: insights.operational.escalated,
        }) ?? []
      }
    >
      {children}
    </AppShell>
  );
}
