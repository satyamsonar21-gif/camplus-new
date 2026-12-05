import type { ReactNode } from "react";
import { PageTransition } from "@/presentation";

export default function AuthTemplate({
  children,
}: {
  readonly children: ReactNode;
}) {
  return <PageTransition>{children}</PageTransition>;
}
