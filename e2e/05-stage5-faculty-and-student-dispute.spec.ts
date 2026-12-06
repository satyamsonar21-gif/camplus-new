import { expect, test } from "@playwright/test";
import {
  BASE_URL,
  CANARY_SECRET,
  HttpCookieClient,
  attachErrorBudget,
  getAccount,
  loadAccounts,
  readState,
  saveScreenshot,
  serviceRest,
  uiLogin,
  updateState,
} from "./helpers";

test.describe("[Stages 4, 5 & 6A] HOD Triage Assign, Faculty Investigation, Clarification, Resolution & Dispute", () => {
  test("HOD (COMP) assigns to Faculty (COMP) -> Faculty investigates, adds internal canary note & requests clarification -> Student replies -> Faculty resolves -> Student disputes", async ({
    browser,
  }) => {
    test.setTimeout(180_000);
    const bundle = loadAccounts();
    const state = readState();
    const complaintId = state.complaint1Id;
    const trackingRef = state.trackingRef1;
    expect(complaintId).toBeTruthy();
    expect(trackingRef).toBeTruthy();

    const hod = getAccount(bundle, "hodComp");
    const faculty = getAccount(bundle, "facultyComp");
    const student = getAccount(bundle, "studentA");

    // 1) HOD (COMP) triage & assign to Faculty (COMP)
    const hodCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const hodPage = await hodCtx.newPage();
    const hodBudget = attachErrorBudget(hodPage, "stage5-hod-assign");
    await uiLogin(hodPage, hod.email, bundle.sharedPassword);
    await expect(hodPage.locator("main")).toContainText(trackingRef!);

    await hodPage.goto(`${BASE_URL}/hod/complaints/${complaintId}`, {
      waitUntil: "networkidle",
    });
    await hodPage.locator("#assign-handler-select").selectOption(faculty.userId);
    await hodPage
      .locator("#assign-reason-input")
      .fill("Assigning Room 204 projector failure to COMP lab handler.");

    const assignPromise = hodPage.waitForResponse(
      (r) =>
        r.url().includes(`/api/complaints/${complaintId}/assignments`) &&
        r.request().method() === "POST"
    );
    await hodPage.getByRole("button", { name: /^Assign Handler$/i }).click();
    const assignResp = await assignPromise;
    expect(assignResp.status()).toBe(200);
    await expect(hodPage.locator("text=Handler assigned.")).toBeVisible();
    await saveScreenshot(hodPage, "stage6-hod-assigned.png");
    hodBudget.assertClean();
    await hodCtx.close();

    // 2) Faculty (COMP) opens /faculty queue -> In progress -> Internal canary note -> Request clarification
    const facCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const facPage = await facCtx.newPage();
    const facBudget = attachErrorBudget(facPage, "stage5-faculty");
    await uiLogin(facPage, faculty.email, bundle.sharedPassword);
    await expect(facPage.locator("main")).toContainText(trackingRef!);

    await facPage.goto(`${BASE_URL}/faculty/complaints/${complaintId}`, {
      waitUntil: "networkidle",
    });

    await facPage
      .locator("#transition-reason-input")
      .fill("Started on-site hardware check in Room 204.");
    const inProgPromise = facPage.waitForResponse(
      (r) =>
        r.url().endsWith(`/api/complaints/${complaintId}`) &&
        r.request().method() === "PATCH"
    );
    await facPage.getByRole("button", { name: /^Move to In progress$/i }).click();
    expect((await inProgPromise).status()).toBe(200);
    await expect(facPage.locator("text=Status updated to In progress.")).toBeVisible();

    // Post internal canary note
    await facPage
      .getByLabel(/Internal handler note \(hidden from Student\)/i)
      .check();
    await facPage
      .getByLabel(/^Message$/i)
      .fill(`Confidential inspection log: ${CANARY_SECRET} lamp hours exceeded.`);
    const notePromise = facPage.waitForResponse(
      (r) =>
        r.url().includes(`/api/complaints/${complaintId}/clarifications`) &&
        r.request().method() === "POST"
    );
    await facPage.getByRole("button", { name: /^Post Entry$/i }).click();
    expect((await notePromise).status()).toBe(201);
    await expect(facPage.locator(`text=${CANARY_SECRET}`)).toBeVisible();

    // Request clarification (transitions to Awaiting information)
    await facPage.getByLabel(/Request clarification from Student/i).check();
    await facPage
      .getByLabel(/^Message$/i)
      .fill("Does the HDMI indicator blink red or amber when powered on?");
    const clarPromise = facPage.waitForResponse(
      (r) =>
        r.url().includes(`/api/complaints/${complaintId}/clarifications`) &&
        r.request().method() === "POST"
    );
    await facPage.getByRole("button", { name: /^Post Entry$/i }).click();
    const clarResp = await clarPromise;
    expect(clarResp.status()).toBe(201);
    const clarJson = (await clarResp.json()) as { status: string };
    expect(clarJson.status).toBe("Awaiting information");
    await saveScreenshot(facPage, "stage5-faculty-awaiting-info.png");

    // 3) Student receives clarification notification without canary & replies -> In progress
    const stuCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const stuPage = await stuCtx.newPage();
    const stuBudget = attachErrorBudget(stuPage, "stage4-student-clarify-dispute");
    await uiLogin(stuPage, student.email, bundle.sharedPassword);

    const stuApi = new HttpCookieClient("stage5-stu-check");
    expect(await stuApi.login(student.email, bundle.sharedPassword)).toBe(200);
    const notifsRes = await stuApi.req("/api/notifications");
    expect(notifsRes.status).toBe(200);
    expect(notifsRes.text).not.toContain(CANARY_SECRET);

    await stuPage.goto(`${BASE_URL}/student/complaints/${complaintId}`, {
      waitUntil: "networkidle",
    });
    expect(await stuPage.content()).not.toContain(CANARY_SECRET);
    await stuPage
      .getByLabel(/Clarification Response/i)
      .fill("Confirmed: indicator blinks solid red three times after boot.");
    const replyPromise = stuPage.waitForResponse(
      (r) =>
        r.url().includes(`/api/complaints/${complaintId}/clarifications`) &&
        r.request().method() === "POST"
    );
    await stuPage.getByRole("button", { name: /^Send Response$/i }).click();
    const replyResp = await replyPromise;
    expect(replyResp.status()).toBe(201);
    const replyJson = (await replyResp.json()) as { status: string };
    expect(replyJson.status).toBe("In progress");

    // 4) Faculty submits resolution -> Resolved
    await facPage.goto(`${BASE_URL}/faculty/complaints/${complaintId}`, {
      waitUntil: "networkidle",
    });
    await facPage
      .locator("#resolution-summary-input")
      .fill("Replaced Room 204 projector UHP lamp module and verified display output.");
    const resolvePromise = facPage.waitForResponse(
      (r) =>
        r.url().includes(`/api/complaints/${complaintId}/resolve`) &&
        r.request().method() === "POST"
    );
    await facPage.getByRole("button", { name: /^Mark as Resolved$/i }).click();
    const resolveResp = await resolvePromise;
    expect(resolveResp.status()).toBe(200);
    await expect(facPage.locator("text=Complaint marked as Resolved.")).toBeVisible();
    await saveScreenshot(facPage, "stage5-faculty-resolved.png");

    // 5) Student disputes Resolved -> active In progress; active resolved_* cleared & audit kept
    await stuPage.goto(`${BASE_URL}/student/complaints/${complaintId}`, {
      waitUntil: "networkidle",
    });
    await stuPage
      .locator("#transition-reason-input")
      .fill("HDMI audio output drops intermittently after 5 minutes.");
    const disputePromise = stuPage.waitForResponse(
      (r) =>
        r.url().endsWith(`/api/complaints/${complaintId}`) &&
        r.request().method() === "PATCH"
    );
    await stuPage
      .getByRole("button", { name: /Dispute Resolution \(In progress\)/i })
      .click();
    const disputeResp = await disputePromise;
    expect(disputeResp.status()).toBe(200);
    await expect(stuPage.locator("text=Status updated to In progress.")).toBeVisible();
    await saveScreenshot(stuPage, "stage4-student-disputed.png");

    const dbRow = (await serviceRest(
      `/rest/v1/complaints?id=eq.${complaintId}&select=status,resolved_at,resolved_by,resolution_summary,version`
    )) as { json: Array<Record<string, unknown>> };
    const row = dbRow.json?.[0];
    expect(row?.status).toBe("In progress");
    expect(row?.resolved_at).toBeNull();
    expect(row?.resolved_by).toBeNull();
    expect(row?.resolution_summary).toBeNull();

    const dbAudit = (await serviceRest(
      `/rest/v1/complaint_audit_history?complaint_id=eq.${complaintId}&select=to_status`
    )) as { json: Array<{ to_status: string | null }> };
    expect(dbAudit.json.some((e) => e.to_status === "Resolved")).toBe(true);

    updateState((s) => {
      s.evidence.stage5AndDispute = {
        complaintId,
        postDisputeVersion: row?.version,
        resolvedCleared: true,
        priorResolvedAuditPreserved: true,
      };
    });

    facBudget.assertClean();
    stuBudget.assertClean();
    await facCtx.close();
    await stuCtx.close();
  });
});
