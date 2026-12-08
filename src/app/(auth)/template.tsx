"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { PageTransition } from "@/presentation";

export default function AuthTemplate({
  children,
}: {
  readonly children: ReactNode;
}) {
  const pathname = usePathname();
  if (pathname === "/login") {
    return <>{children}</>;
  }
  return <PageTransition>{children}</PageTransition>;
}
