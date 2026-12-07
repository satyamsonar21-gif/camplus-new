import type { ReactNode } from "react";
import { AppShell, getRoleNavItems } from "@/presentation";
import {
  getCachedDashboardInsights,
  getCachedMyNotifications,
  requireRoleAccess,
} from "../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function DirectorLayout({
  children,
}: {
  readonly children: ReactNode;
}) {
  const { actor, container } = await requireRoleAccess("Director");

  const [insights, notifs] = await Promise.all([
    getCachedDashboardInsights(container, actor),
    getCachedMyNotifications(container, actor, 20),
  ]);

  const unreadNotifications = notifs.items.filter((n) => !n.readAt).length;

  return (
    <AppShell
      role={actor.role}
      userFullName={actor.fullName}
      departmentLabel="Institution-Wide Authority"
      notificationsHref="/director/notifications"
      navItems={
        getRoleNavItems(actor.role, {
          unreadNotifications,
          escalated: insights.operational.escalated,
        }) ?? []
      }
    >
      {children}
    </AppShell>
  );
}
