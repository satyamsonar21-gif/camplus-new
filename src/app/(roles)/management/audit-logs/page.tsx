import { AdminAuditLogViewer } from "@/modules/administration/presentation";
import { requireRoleAccess } from "../../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function ManagementAuditLogsPage() {
  const { actor, container } = await requireRoleAccess(
    "Institutional Management"
  );
  const initialData = await container.inspectAdminAuditLogsUseCase.execute(
    actor,
    { page: 1, pageSize: 25 }
  );

  return <AdminAuditLogViewer initialData={initialData} />;
}
