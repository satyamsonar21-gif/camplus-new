import { expect, test } from "@playwright/test";
import {
  BASE_URL,
  CANARY_SECRET,
  DEPTS,
  HttpCookieClient,
  VALID_PNG_BYTES,
  attachErrorBudget,
  getAccount,
  loadAccounts,
  readState,
  uiLogin,
} from "./helpers";

test.describe("[Stage 11] Security — URL Tampering, IDOR, Isolation, SoD, Redaction & Closed Immutability", () => {
  test("Cross-role URL tampering: Student navigating to /faculty, /hod, /director, /management redirects to /student", async ({
    page,
  }) => {
    const bundle = loadAccounts();
    const student = getAccount(bundle, "studentA");
    const budget = attachErrorBudget(page, "stage11-cross-role-urls");

    await uiLogin(page, student.email, bundle.sharedPassword);
    for (const target of ["/faculty", "/hod", "/director", "/management"]) {
      await page.goto(`${BASE_URL}${target}`, { waitUntil: "networkidle" });
      expect(new URL(page.url()).pathname).toBe("/student");
    }

    budget.assertClean();
  });

  test("IDOR (TC-03): Student B rejected (403/404) on GET/PATCH, clarifications & attachment signed-url", async () => {
    const bundle = loadAccounts();
    const state = readState();
    const studentB = getAccount(bundle, "studentB");
    const stuBApi = new HttpCookieClient("stage11-idor");
    expect(await stuBApi.login(studentB.email, bundle.sharedPassword)).toBe(200);

    const getRes = await stuBApi.req(`/api/complaints/${state.unassignedCompId}`);
    expect([403, 404]).toContain(getRes.status);
    expect(getRes.text).not.toContain(state.unassignedCompRef!);

    const patchRes = await stuBApi.req(`/api/complaints/${state.unassignedCompId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expectedVersion: 1, toStatus: "In progress" }),
    });
    expect([403, 404]).toContain(patchRes.status);

    const clarRes = await stuBApi.req(
      `/api/complaints/${state.unassignedCompId}/clarifications`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messageType: "response",
          visibility: "complainant_and_handlers",
          body: "IDOR attempt by Student B",
        }),
      }
    );
    expect([403, 404]).toContain(clarRes.status);

    const attRes = await stuBApi.req(
      `/api/attachments/${state.attachment1Id}/signed-url`
    );
    expect([403, 404]).toContain(attRes.status);
  });

  test("Dept & Assignment Isolation (TC-04 / TC-05): HOD COMP vs IT/post-forward & unassigned Faculty -> 403 FORBIDDEN", async () => {
    const bundle = loadAccounts();
    const state = readState();
    const hodComp = getAccount(bundle, "hodComp");
    const facComp = getAccount(bundle, "facultyComp");

    // 1) HOD COMP mutating IT complaint -> 403/404
    const hodApi = new HttpCookieClient("stage11-hod-comp");
    expect(await hodApi.login(hodComp.email, bundle.sharedPassword)).toBe(200);
    const itMut = await hodApi.req(`/api/complaints/${state.itComplaintId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expectedVersion: 1, toStatus: "Under review" }),
    });
    expect([403, 404]).toContain(itMut.status);

    // 2) HOD COMP mutating post-forward complaint1Id -> 403/404, read-only GET -> 200
    const postFwdRead = await hodApi.req(`/api/complaints/${state.complaint1Id}`);
    expect(postFwdRead.status).toBe(200);
    const postFwdPatch = await hodApi.req(`/api/complaints/${state.complaint1Id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expectedVersion: 7, toStatus: "In progress" }),
    });
    expect([403, 404]).toContain(postFwdPatch.status);

    // 3) Unassigned Faculty COMP mutating unassigned COMP complaint -> 403 FORBIDDEN (NOT 409)
    const facApi = new HttpCookieClient("stage11-unassigned-fac");
    expect(await facApi.login(facComp.email, bundle.sharedPassword)).toBe(200);
    const facUnassigned = await facApi.req(
      `/api/complaints/${state.unassignedCompId}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedVersion: 1, toStatus: "Under review" }),
      }
    );
    expect(facUnassigned.status).toBe(403);
    expect((facUnassigned.json?.error as { code?: string })?.code).toBe(
      "FORBIDDEN"
    );
  });

  test("Separation of Duties, Anti-Self-Elevation & Analytics/Admin RBAC", async () => {
    const bundle = loadAccounts();
    const state = readState();
    const mgmt = getAccount(bundle, "management");
    const student = getAccount(bundle, "studentA");
    const faculty = getAccount(bundle, "facultyComp");

    // 1) Management cannot mutate/resolve complaints or self-elevate
    const mgmtApi = new HttpCookieClient("stage11-mgmt-sod");
    expect(await mgmtApi.login(mgmt.email, bundle.sharedPassword)).toBe(200);
    expect(
      (
        await mgmtApi.req(`/api/complaints/${state.unassignedCompId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ expectedVersion: 1, toStatus: "Under review" }),
        })
      ).status
    ).toBe(403);

    expect(
      (
        await mgmtApi.req(`/api/complaints/${state.unassignedCompId}/resolve`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            expectedVersion: 1,
            resolutionSummary: "SoD violation test",
          }),
        })
      ).status
    ).toBe(403);

    const selfGrant = await mgmtApi.req("/api/admin/role-assignments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "provision",
        data: {
          targetUserId: mgmt.userId,
          roleCode: "Director",
          approvalReference: "SELF-ELEVATE",
        },
      }),
    });
    expect(selfGrant.status).toBe(403);

    // 2) Student & Faculty blocked from analytics/summary, analytics/export, admin/*
    for (const [label, acc] of [
      ["student", student],
      ["faculty", faculty],
    ] as const) {
      const api = new HttpCookieClient(`stage11-${label}-rbac`);
      expect(await api.login(acc.email, bundle.sharedPassword)).toBe(200);
      for (const path of [
        "/api/analytics/summary",
        "/api/analytics/export?format=csv",
        "/api/admin/reference-data",
        "/api/admin/role-assignments",
        "/api/admin/audit-logs",
      ]) {
        const res = await api.req(path);
        expect(res.status, `${label} GET ${path}`).toBe(403);
      }
    }
  });

  test("Internal Note Redaction (TC-08) & Closed Immutability across all 7 endpoints (TC-06 -> 409)", async ({
    page,
  }) => {
    const bundle = loadAccounts();
    const state = readState();
    const student = getAccount(bundle, "studentA");
    const director = getAccount(bundle, "director");
    const hodIt = getAccount(bundle, "hodIt");

    // 1) Internal Note Redaction across Student API JSON, Student DOM, and Notifications
    const stuApi = new HttpCookieClient("stage11-redaction");
    expect(await stuApi.login(student.email, bundle.sharedPassword)).toBe(200);
    const detailJsonRes = await stuApi.req(`/api/complaints/${state.complaint1Id}`);
    expect(detailJsonRes.status).toBe(200);
    expect(detailJsonRes.text).not.toContain(CANARY_SECRET);
    const closedVer = Number(detailJsonRes.json?.version ?? 1);

    const notifsRes = await stuApi.req("/api/notifications");
    expect(notifsRes.text).not.toContain(CANARY_SECRET);

    const budget = attachErrorBudget(page, "stage11-redaction-dom");
    await uiLogin(page, student.email, bundle.sharedPassword);
    await page.goto(`${BASE_URL}/student/complaints/${state.complaint1Id}`, {
      waitUntil: "networkidle",
    });
    expect(await page.content()).not.toContain(CANARY_SECRET);
    expect(await page.locator("body").innerText()).not.toContain(CANARY_SECRET);
    budget.assertClean();

    // 2) Closed Immutability across all 7 mutation endpoints -> 409 Conflict
    const dirApi = new HttpCookieClient("stage11-closed-dir");
    expect(await dirApi.login(director.email, bundle.sharedPassword)).toBe(200);
    const hodItApi = new HttpCookieClient("stage11-closed-hodit");
    expect(await hodItApi.login(hodIt.email, bundle.sharedPassword)).toBe(200);

    const cPatch = await dirApi.req(`/api/complaints/${state.complaint1Id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        expectedVersion: closedVer,
        toStatus: "In progress",
        reason: "Attempt reopen closed",
      }),
    });
    expect(cPatch.status, `PATCH closed got ${cPatch.status}: ${cPatch.text}`).toBe(409);

    const cResolve = await dirApi.req(
      `/api/complaints/${state.complaint1Id}/resolve`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expectedVersion: closedVer,
          resolutionSummary: "Attempt resolve closed",
        }),
      }
    );
    expect(cResolve.status, `resolve closed got ${cResolve.status}: ${cResolve.text}`).toBe(409);

    const cAssign = await hodItApi.req(
      `/api/complaints/${state.complaint1Id}/assignments`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetAssigneeId: hodIt.userId,
          reason: "Attempt assign closed",
          expectedVersion: closedVer,
        }),
      }
    );
    expect(cAssign.status, `assignments closed got ${cAssign.status}: ${cAssign.text}`).toBe(409);

    const cFwd = await hodItApi.req(
      `/api/complaints/${state.complaint1Id}/forwards`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          toDepartmentId: DEPTS.COMP,
          reason: "Attempt forward closed",
          expectedVersion: closedVer,
        }),
      }
    );
    expect(cFwd.status, `forwards closed got ${cFwd.status}: ${cFwd.text}`).toBe(409);

    const cEsc = await hodItApi.req(
      `/api/complaints/${state.complaint1Id}/escalations`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetRoleCode: "Director",
          reason: "Attempt escalate closed",
          expectedVersion: closedVer,
        }),
      }
    );
    expect(cEsc.status, `escalations closed got ${cEsc.status}: ${cEsc.text}`).toBe(409);

    const cClar = await stuApi.req(
      `/api/complaints/${state.complaint1Id}/clarifications`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messageType: "response",
          visibility: "complainant_and_handlers",
          body: "Attempt clarify closed",
        }),
      }
    );
    expect(cClar.status, `clarifications closed got ${cClar.status}: ${cClar.text}`).toBe(409);

    const cAtt = await stuApi.req(
      `/api/complaints/${state.complaint1Id}/attachments/intent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          originalFilename: "closed.png",
          declaredMimeType: "image/png",
          byteSize: VALID_PNG_BYTES.length,
        }),
      }
    );
    expect(cAtt.status, `attachments/intent closed got ${cAtt.status}: ${cAtt.text}`).toBe(409);
  });
});
