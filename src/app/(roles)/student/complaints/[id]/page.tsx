import { renderScopedComplaintDetailPage } from "../../../_lib/complaint-detail-loader";

export const dynamic = "force-dynamic";

export default async function StudentComplaintDetailPage({
  params,
}: {
  readonly params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return renderScopedComplaintDetailPage({
    expectedRole: "Student",
    complaintId: id,
    backHref: "/student/complaints",
  });
}
