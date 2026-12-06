import { NotificationsInboxView } from "@/modules/notifications/presentation";
import { requireRoleAccess } from "../../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function DirectorNotificationsPage() {
  const { actor, container } = await requireRoleAccess("Director");
  const initialData = await container.listMyNotificationsUseCase.execute(
    actor,
    { page: 1, pageSize: 20 }
  );

  return (
    <NotificationsInboxView
      complaintDetailBasePath="/director/complaints"
      initialData={initialData}
    />
  );
}
