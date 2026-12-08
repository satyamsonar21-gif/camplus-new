import { ComplaintSubmissionForm } from "@/modules/complaints/presentation";
import { getCachedActiveTaxonomy, requireRoleAccess } from "../../_lib/role-guard";

export const dynamic = "force-dynamic";

export default async function StudentSubmitComplaintPage({
  searchParams,
}: {
  readonly searchParams: Promise<{ recurrenceOf?: string; ref?: string }>;
}) {
  const { actor, container } = await requireRoleAccess("Student");
  const [taxonomy, params] = await Promise.all([
    getCachedActiveTaxonomy(container, actor),
    searchParams,
  ]);

  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const recurrenceOfComplaintId =
    params.recurrenceOf && uuidRegex.test(params.recurrenceOf)
      ? params.recurrenceOf
      : null;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Submit a Complaint
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Submitted under your verified institutional identity. Choose the
          relevant category and department for timely review.
        </p>
      </div>

      <ComplaintSubmissionForm
        taxonomy={taxonomy}
        defaultDepartmentId={actor.departmentId}
        recurrenceOfComplaintId={recurrenceOfComplaintId}
        recurrenceTrackingRef={params.ref ?? null}
      />
    </div>
  );
}
