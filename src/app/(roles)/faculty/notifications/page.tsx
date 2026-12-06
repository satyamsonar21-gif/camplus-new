import { NotificationsInboxView } from "@/modules/notifications/presentation";
import { requireRoleAccess } from "../../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function FacultyNotificationsPage() {
  const { actor, container } = await requireRoleAccess("Faculty");
  const initialData = await container.listMyNotificationsUseCase.execute(
    actor,
    { page: 1, pageSize: 20 }
  );

  return (
    <NotificationsInboxView
      complaintDetailBasePath="/faculty/complaints"
      initialData={initialData}
    />
  );
}
