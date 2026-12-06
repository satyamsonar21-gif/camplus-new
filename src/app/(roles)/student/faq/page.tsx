import { requireRoleAccess } from "../../_lib/role-guard";
import { StudentFaqClient } from "./FaqClient";

export const dynamic = "force-dynamic";

export default async function StudentFaqPage() {
  await requireRoleAccess("Student");
  return <StudentFaqClient />;
}
