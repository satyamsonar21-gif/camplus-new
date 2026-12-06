import { redirect } from "next/navigation";
import { ApplicationError } from "@/shared/application";
import { DomainError } from "@/shared/domain";
import { createRequestContainer } from "@/shared/infrastructure/composition";
import { getRoleHomePath } from "@/presentation";

export const dynamic = "force-dynamic";

export default async function ProfileRedirectPage() {
  try {
    const container = await createRequestContainer();
    const actor = await container.resolveCallerIdentity();
    redirect(`${getRoleHomePath(actor.role)}/profile`);
  } catch (error) {
    if (error instanceof DomainError && error.code === "FORBIDDEN") {
      redirect("/pending-approval");
    }
    if (error instanceof ApplicationError) {
      if (error.code === "UNAUTHENTICATED") {
        redirect("/login?next=/profile");
      }
      if (error.code === "FORBIDDEN") {
        redirect("/pending-approval");
      }
    }
    throw error;
  }
}
