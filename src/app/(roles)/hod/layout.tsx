import type { ReactNode } from "react";
import { AppShell, getRoleNavItems } from "@/presentation";
import { requireRoleAccess } from "../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function HodLayout({
  children,
}: {
  readonly children: ReactNode;
}) {
  const { actor } = await requireRoleAccess("HOD");

  return (
    <AppShell
      role={actor.role}
      userFullName={actor.fullName}
      departmentLabel={actor.departmentId ? "Department Head" : null}
      navItems={getRoleNavItems(actor.role)}
    >
      {children}
    </AppShell>
  );
}
