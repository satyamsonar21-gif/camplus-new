import { RoleGovernanceConsole } from "@/modules/administration/presentation";
import {
  getCachedActiveTaxonomy,
  getCachedRoleGovernanceDirectory,
  requireRoleAccess,
} from "../../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function ManagementRolesPage() {
  const { actor, container } = await requireRoleAccess(
    "Institutional Management"
  );
  const [directory, taxonomy] = await Promise.all([
    getCachedRoleGovernanceDirectory(container, actor),
    getCachedActiveTaxonomy(container, actor),
  ]);

  return (
    <RoleGovernanceConsole
      initialDirectory={directory}
      departments={taxonomy.departments}
    />
  );
}
