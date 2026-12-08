import { ReferenceDataConsole } from "@/modules/administration/presentation";
import { getCachedReferenceDataList, requireRoleAccess } from "../../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function ManagementReferenceDataPage() {
  const { actor, container } = await requireRoleAccess(
    "Institutional Management"
  );
  const initialSnapshot = await getCachedReferenceDataList(container, actor);

  return <ReferenceDataConsole initialSnapshot={initialSnapshot} />;
}
