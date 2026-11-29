import type { ReactNode } from "react";
import { AppShell } from "@/presentation";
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
      navItems={[
        { href: "/management", label: "Governance Overview" },
        {
          href: "/management/reference-data",
          label: "Reference Data & Policies",
        },
        { href: "/management/roles", label: "Role Provisioning" },
        { href: "/management/reports", label: "Aggregate Reports" },
        { href: "/management/audit-logs", label: "Admin Audit Logs" },
      ]}
    >
      {children}
    </AppShell>
  );
}
