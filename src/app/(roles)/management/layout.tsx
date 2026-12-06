import type { ReactNode } from "react";
import { AppShell, getRoleNavItems } from "@/presentation";
import { requireRoleAccess } from "../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function ManagementLayout({
  children,
}: {
  readonly children: ReactNode;
}) {
  const { actor } = await requireRoleAccess("Institutional Management");

  return (
    <AppShell
      role={actor.role}
      userFullName={actor.fullName}
      navItems={getRoleNavItems(actor.role)}
    >
      {children}
    </AppShell>
  );
}
