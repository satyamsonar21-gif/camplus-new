import type { ReactNode } from "react";
import { AppShell } from "@/presentation";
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
      navItems={[
        { href: "/hod", label: "Department Queue", icon: "complaints" },
        {
          href: "/hod/analytics",
          label: "Department Analytics",
          icon: "analytics",
        },
      ]}
    >
      {children}
    </AppShell>
  );
}
