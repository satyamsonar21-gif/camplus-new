import type { ReactNode } from "react";
import { AppShell, getRoleNavItems } from "@/presentation";
import { requireRoleAccess } from "../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function ManagementLayout({
  children,
}: {
  readonly children: ReactNode;
}) {
  const { actor, container } = await requireRoleAccess("Institutional Management");

  const notifs = await container.listMyNotificationsUseCase.execute(actor, {
    page: 1,
    pageSize: 20,
  });
  const unreadNotifications = notifs.items.filter((n) => !n.readAt).length;

  return (
    <AppShell
      role={actor.role}
      userFullName={actor.fullName}
      departmentLabel="Institutional Governance"
      notificationsHref="/management/notifications"
      navItems={
        getRoleNavItems(actor.role, { unreadNotifications }) ?? []
      }
    >
      {children}
    </AppShell>
  );
}
