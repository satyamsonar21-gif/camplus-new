import { HandlerNotesView } from "@/modules/complaints/presentation";
import { requireRoleAccess } from "../../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function FacultyNotesPage() {
  const { actor, container } = await requireRoleAccess("Faculty");
  const initialNotes = await container.listHandlerNotesUseCase.execute(actor);

  return (
    <HandlerNotesView
      initialNotes={initialNotes}
      detailBasePath="/faculty/complaints"
    />
  );
}
