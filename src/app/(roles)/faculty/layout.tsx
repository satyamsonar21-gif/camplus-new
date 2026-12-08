import type { ReactNode } from "react";
import { AppShell, getRoleNavItems } from "@/presentation";
import {
  getCachedActiveTaxonomy,
  getCachedMyNotifications,
  getCachedPersonalDashboardMetrics,
  requireRoleAccess,
} from "../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function FacultyLayout({
  children,
}: {
  readonly children: ReactNode;
}) {
  const { actor, container } = await requireRoleAccess("Faculty");

  const [metrics, notifs, taxonomy] = await Promise.all([
    getCachedPersonalDashboardMetrics(container, actor),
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
      notificationsHref="/faculty/notifications"
      navItems={
        getRoleNavItems(actor.role, {
          unreadNotifications,
          newAssignments: metrics.newAssignmentsCount,
          underInvestigation: metrics.underInvestigationCount,
          awaitingResponse: metrics.awaitingInfoCount,
        }) ?? []
      }
    >
      {children}
    </AppShell>
  );
}
