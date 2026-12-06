import { NotificationsInboxView } from "@/modules/notifications/presentation";
import { requireRoleAccess } from "../../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function HodNotificationsPage() {
  const { actor, container } = await requireRoleAccess("HOD");
  const initialData = await container.listMyNotificationsUseCase.execute(
    actor,
    { page: 1, pageSize: 20 }
  );

  return (
    <NotificationsInboxView
      complaintDetailBasePath="/hod/complaints"
      initialData={initialData}
    />
  );
}
