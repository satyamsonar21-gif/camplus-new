import type { ReactNode } from "react";
import { AppShell } from "@/presentation";
import { requireRoleAccess } from "../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function FacultyLayout({
  children,
}: {
  readonly children: ReactNode;
}) {
  const { actor } = await requireRoleAccess("Faculty");

  return (
    <AppShell
      role={actor.role}
      userFullName={actor.fullName}
      navItems={[{ href: "/faculty", label: "Assigned Queue", icon: "complaints" }]}
    >
      {children}
    </AppShell>
  );
}
