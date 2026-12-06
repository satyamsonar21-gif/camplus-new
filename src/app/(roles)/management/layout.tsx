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
        { href: "/management", label: "Governance Overview", icon: "overview" },
        {
          href: "/management/reference-data",
          label: "Reference Data & Policies",
          icon: "reference-data",
        },
        { href: "/management/roles", label: "Role Provisioning", icon: "roles" },
        {
          href: "/management/reports",
          label: "Aggregate Reports",
          icon: "analytics",
        },
        {
          href: "/management/audit-logs",
          label: "Admin Audit Logs",
          icon: "audit-logs",
        },
      ]}
    >
      {children}
    </AppShell>
  );
}
