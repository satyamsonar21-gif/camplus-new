import type { ReactNode } from "react";
import { AppShell } from "@/presentation";
import { requireRoleAccess } from "../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function DirectorLayout({
  children,
}: {
  readonly children: ReactNode;
}) {
  const { actor } = await requireRoleAccess("Director");

  return (
    <AppShell
      role={actor.role}
      userFullName={actor.fullName}
      navItems={[
        { href: "/director", label: "Institution Oversight", icon: "overview" },
        {
          href: "/director/analytics",
          label: "Institution Analytics",
          icon: "analytics",
        },
      ]}
    >
      {children}
    </AppShell>
  );
}
