import { ProfileSettingsView } from "@/presentation";
import { requireRoleAccess } from "../../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function FacultySettingsPage() {
  const { actor, container } = await requireRoleAccess("Faculty");
  const initialProfile = await container.getMyProfileUseCase.execute(actor);
  return <ProfileSettingsView mode="settings" initialProfile={initialProfile} />;
}
