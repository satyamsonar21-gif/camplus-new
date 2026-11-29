import { RoleGovernanceConsole } from "@/modules/administration/presentation";
import { requireRoleAccess } from "../../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function ManagementRolesPage() {
  const { actor, container } = await requireRoleAccess(
    "Institutional Management"
  );
  const [directory, taxonomy] = await Promise.all([
    container.manageRoleGovernanceUseCase.listDirectory(actor),
    container.listActiveReferenceTaxonomyUseCase.execute(actor),
  ]);

  return (
    <RoleGovernanceConsole
      initialDirectory={directory}
      departments={taxonomy.departments}
    />
  );
}
