import { requireRoleAccess } from "../../_lib/role-guard";
import { StudentKnowledgeBaseClient } from "./KnowledgeBaseClient";

export const dynamic = "force-dynamic";

export default async function StudentKnowledgeBasePage() {
  await requireRoleAccess("Student");
  return <StudentKnowledgeBaseClient />;
}
