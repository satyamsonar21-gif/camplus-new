"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { PageTransition } from "@/presentation";

// /login is excluded so ViewTransition captures the cp-login-entry card at full scale and opacity.
const ROUTES_WITHOUT_PAGE_TRANSITION = new Set(["/login"]);

export default function AuthTemplate({
  children,
}: {
  readonly children: ReactNode;
}) {
  const pathname = usePathname();
  if (ROUTES_WITHOUT_PAGE_TRANSITION.has(pathname)) {
    return <>{children}</>;
  }
  return <PageTransition>{children}</PageTransition>;
}
