import { ProfileSettingsView } from "@/presentation";
import { requireRoleAccess } from "../../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function StudentSettingsPage() {
  const { actor, container } = await requireRoleAccess("Student");
  const initialProfile = await container.getMyProfileUseCase.execute(actor);
  return <ProfileSettingsView mode="settings" initialProfile={initialProfile} />;
}
