import { expect, test } from "@playwright/test";
import {
  getAccount,
  getSupabaseJwt,
  loadAccounts,
  loadEnv,
  readState,
  serviceRest,
} from "./helpers";

test.describe("[Stage 10] Database Persistence, Audit Integrity & Direct 42501 RLS", () => {
  test("Verify persisted complaints, assignments, forwards, escalations, clarifications, attachments, audit & outbox in Supabase", async () => {
    const state = readState();
    const complaintId = state.complaint1Id!;
    const recurrenceId = state.recurrenceId!;
    expect(complaintId).toBeTruthy();
    expect(recurrenceId).toBeTruthy();

    // 1) complaints table: Closed status, tracking_ref, version, recurrence link
    const compRes = await serviceRest(
      `/rest/v1/complaints?id=eq.${complaintId}&select=id,tracking_ref,status,version`
    );
    expect(compRes.ok).toBe(true);
    const compRow = (compRes.json as Array<Record<string, unknown>>)[0];
    expect(compRow?.tracking_ref).toBe(state.trackingRef1);
    expect(compRow?.status).toBe("Closed");
    expect(Number(compRow?.version)).toBeGreaterThanOrEqual(7);

    const recRes = await serviceRest(
      `/rest/v1/complaints?id=eq.${recurrenceId}&select=id,tracking_ref,status,recurrence_of_complaint_id`
    );
    expect(recRes.ok).toBe(true);
    const recRow = (recRes.json as Array<Record<string, unknown>>)[0];
    expect(recRow?.recurrence_of_complaint_id).toBe(complaintId);
    expect(recRow?.status).toBe("Submitted");

    // 2) Child workflow tables
    const assignRes = await serviceRest(
      `/rest/v1/complaint_assignments?complaint_id=eq.${complaintId}&select=id,assigned_to`
    );
    expect((assignRes.json as unknown[]).length).toBeGreaterThanOrEqual(1);

    const fwdRes = await serviceRest(
      `/rest/v1/complaint_forwards?complaint_id=eq.${complaintId}&select=id,to_department_id`
    );
    expect((fwdRes.json as unknown[]).length).toBeGreaterThanOrEqual(1);

    const escRes = await serviceRest(
      `/rest/v1/complaint_escalations?complaint_id=eq.${complaintId}&select=id,target_role_id,escalation_level,status`
    );
    expect(escRes.ok, `complaint_escalations query failed: ${escRes.text}`).toBe(true);
    expect((escRes.json as unknown[]).length).toBeGreaterThanOrEqual(1);

    const clarRes = await serviceRest(
      `/rest/v1/complaint_clarifications?complaint_id=eq.${complaintId}&select=id,message_type,visibility`
    );
    const clarRows = clarRes.json as Array<{ message_type: string; visibility: string }>;
    expect(clarRows.some((r) => r.visibility === "handlers_only")).toBe(true);
    expect(clarRows.some((r) => r.message_type === "request")).toBe(true);
    expect(clarRows.some((r) => r.message_type === "response")).toBe(true);

    const attRes = await serviceRest(
      `/rest/v1/complaint_attachments?id=eq.${state.attachment1Id}&select=id,upload_status`
    );
    expect((attRes.json as Array<{ upload_status: string }>)[0]?.upload_status).toBe(
      "verified"
    );

    // 3) Immutable complaint_audit_history chronological trail including pre-dispute Resolved & final Closed
    const auditRes = await serviceRest(
      `/rest/v1/complaint_audit_history?complaint_id=eq.${complaintId}&select=action_type,from_status,to_status,created_at&order=created_at.asc`
    );
    const auditRows = auditRes.json as Array<{ to_status: string | null }>;
    expect(auditRows.some((r) => r.to_status === "Resolved")).toBe(true);
    expect(auditRows.some((r) => r.to_status === "Closed")).toBe(true);

    // 4) notification_outbox enqueued & processed notifications
    const outboxRes = await serviceRest(
      `/rest/v1/notification_outbox?complaint_id=eq.${complaintId}&select=id,event_type,delivery_status`
    );
    expect(outboxRes.ok, `notification_outbox query failed: ${outboxRes.text}`).toBe(true);
    const outboxRows = outboxRes.json as Array<{
      event_type: string;
      delivery_status: string;
    }>;
    expect(outboxRows.length).toBeGreaterThanOrEqual(1);
    expect(outboxRows.some((r) => r.event_type === "COMPLAINT_SUBMITTED")).toBe(true);
    expect(outboxRows.some((r) => r.delivery_status === "sent")).toBe(true);
  });

  test("Direct authenticated UPDATE/DELETE on complaint_audit_history & complaint_attachments fail with 42501", async () => {
    const bundle = loadAccounts();
    const env = loadEnv();
    const state = readState();
    const student = getAccount(bundle, "studentA");
    const supaUrl = env.NEXT_PUBLIC_SUPABASE_URL || env.SUPABASE_URL!;
    const anonKey =
      env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      env.SUPABASE_ANON_KEY ||
      env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

    const jwt = await getSupabaseJwt(student.email, bundle.sharedPassword);

    // Find an audit row ID
    const auditRows = (await serviceRest(
      `/rest/v1/complaint_audit_history?complaint_id=eq.${state.complaint1Id}&select=id&limit=1`
    )) as { json: Array<{ id: string }> };
    const auditId = auditRows.json[0]!.id;

    const headers = {
      apikey: anonKey,
      Authorization: `Bearer ${jwt}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    };

    const auditUpdate = await fetch(
      `${supaUrl}/rest/v1/complaint_audit_history?id=eq.${auditId}`,
      { method: "PATCH", headers, body: JSON.stringify({ action_type: "tamper" }) }
    );
    expect(auditUpdate.ok).toBe(false);
    expect(await auditUpdate.text()).toContain("42501");

    const auditDelete = await fetch(
      `${supaUrl}/rest/v1/complaint_audit_history?id=eq.${auditId}`,
      { method: "DELETE", headers }
    );
    expect(auditDelete.ok).toBe(false);
    expect(await auditDelete.text()).toContain("42501");

    const attUpdate = await fetch(
      `${supaUrl}/rest/v1/complaint_attachments?id=eq.${state.attachment1Id}`,
      {
        method: "PATCH",
        headers,
        body: JSON.stringify({ upload_status: "rejected" }),
      }
    );
    expect(attUpdate.ok).toBe(false);
    expect(await attUpdate.text()).toContain("42501");

    const attDelete = await fetch(
      `${supaUrl}/rest/v1/complaint_attachments?id=eq.${state.attachment1Id}`,
      { method: "DELETE", headers }
    );
    expect(attDelete.ok).toBe(false);
    expect(await attDelete.text()).toContain("42501");
  });
});
