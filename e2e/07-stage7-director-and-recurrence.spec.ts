import { expect, test } from "@playwright/test";
import {
  BASE_URL,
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

test.describe("[Stages 7 & 4D] Escalation -> Director Closure -> Analytics -> Student Closed Recurrence", () => {
  test("HOD (IT) escalates -> Director sees in /director, resolves, closes & checks /director/analytics -> Student reports linked recurrence", async ({
    browser,
  }) => {
    const bundle = loadAccounts();
    const state = readState();
    const complaintId = state.complaint1Id!;
    const trackingRef = state.trackingRef1!;

    const hodIt = getAccount(bundle, "hodIt");
    const director = getAccount(bundle, "director");
    const student = getAccount(bundle, "studentA");

    // 1) HOD (IT) escalates forwarded complaint to Director
    const hodItCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const hodItPage = await hodItCtx.newPage();
    const hodItBudget = attachErrorBudget(hodItPage, "stage7-hod-it-escalate");
    await uiLogin(hodItPage, hodIt.email, bundle.sharedPassword);
    await hodItPage.goto(`${BASE_URL}/hod/complaints/${complaintId}`, {
      waitUntil: "networkidle",
    });

    await hodItPage.locator("#escalate-target-role").selectOption("Director");
    await hodItPage
      .locator("#escalate-reason-input")
      .fill("Requires Director budget clearance for AV matrix hardware replacement.");
    await hodItPage.getByRole("button", { name: /^Escalate (Complaint|to Director)$/i }).click();

    const escPromise = hodItPage.waitForResponse(
      (r) =>
        r.url().includes(`/api/complaints/${complaintId}/escalations`) &&
        r.request().method() === "POST"
    );
    await hodItPage.getByRole("button", { name: /^Confirm Escalation$/i }).click();
    const escResp = await escPromise;
    expect(escResp.status()).toBe(200);
    await expect(
      hodItPage.locator("text=Complaint escalated to Director.")
    ).toBeVisible();
    hodItBudget.assertClean();
    await hodItCtx.close();

    // 2) Director reviews /director queue, resolves, closes, & checks /director/analytics
    const dirCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const dirPage = await dirCtx.newPage();
    const dirBudget = attachErrorBudget(dirPage, "stage7-director");
    await uiLogin(dirPage, director.email, bundle.sharedPassword);
    await expect(dirPage.locator("main")).toContainText(trackingRef);

    await dirPage.goto(`${BASE_URL}/director/complaints/${complaintId}`, {
      waitUntil: "networkidle",
    });
    await dirPage
      .locator("#resolution-summary-input")
      .fill("Director authorized AV matrix unit replacement; verified operational.");
    const resPromise = dirPage.waitForResponse(
      (r) =>
        r.url().includes(`/api/complaints/${complaintId}/resolve`) &&
        r.request().method() === "POST"
    );
    await dirPage.getByRole("button", { name: /Mark as Resolved/i }).click();
    expect((await resPromise).status()).toBe(200);
    await expect(dirPage.locator("text=Complaint marked as Resolved.")).toBeVisible();

    await dirPage.getByRole("button", { name: /^Close Complaint$/i }).click();
    const closePromise = dirPage.waitForResponse(
      (r) =>
        r.url().includes(`/api/complaints/${complaintId}/close`) &&
        r.request().method() === "POST"
    );
    await dirPage.getByRole("button", { name: /^Confirm Close$/i }).click();
    const closeResp = await closePromise;
    expect(closeResp.status()).toBe(200);
    await expect(
      dirPage.locator("text=Complaint permanently closed.")
    ).toBeVisible();
    await expect(
      dirPage.locator("text=Closed complaint — read-only record")
    ).toBeVisible();
    await saveScreenshot(dirPage, "stage7-director-closed.png");

    await dirPage.goto(`${BASE_URL}/director/analytics`, {
      waitUntil: "networkidle",
    });
    await expect(dirPage.locator("main")).toContainText(/Suppressed \(< 5\)/i);
    await saveScreenshot(dirPage, "stage7-director-analytics.png");

    const dirApi = new HttpCookieClient("stage7-dir-export");
    expect(await dirApi.login(director.email, bundle.sharedPassword)).toBe(200);
    const dirCsv = await dirApi.req("/api/analytics/export?format=csv");
    expect(dirCsv.status).toBe(200);

    dirBudget.assertClean();
    await dirCtx.close();

    // 3) Student views Closed read-only record and files Recurrence complaint
    const stuCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const stuPage = await stuCtx.newPage();
    const stuBudget = attachErrorBudget(stuPage, "stage7-student-recurrence");
    await uiLogin(stuPage, student.email, bundle.sharedPassword);

    await stuPage.goto(`${BASE_URL}/student/complaints/${complaintId}`, {
      waitUntil: "networkidle",
    });
    await expect(
      stuPage.locator("text=Closed complaint — read-only record")
    ).toBeVisible();
    await expect(stuPage.locator("#transition-reason-input")).toHaveCount(0);
    await expect(stuPage.locator('input[type="file"]')).toHaveCount(0);
    await expect(
      stuPage.getByRole("button", { name: /^Send Response$/i })
    ).toHaveCount(0);
    await saveScreenshot(stuPage, "stage7-student-closed-readonly.png");

    await stuPage.getByRole("link", { name: /Report Recurrence/i }).click();
    await stuPage.waitForURL("**/student/submit?recurrenceOf=*");

    await stuPage
      .getByLabel(/Complaint Subject \/ Title/i)
      .fill("[E2E-TEST] Recurrence of Room 204 Projector Failure");
    await stuPage
      .getByLabel(/Detailed Description/i)
      .fill("Projector AV dropout reoccurred after closure during morning CS lecture.");
    const recPromise = stuPage.waitForResponse(
      (r) => r.url().endsWith("/api/complaints") && r.request().method() === "POST"
    );
    await stuPage.getByRole("button", { name: /^Submit Complaint$/i }).click();
    const recResp = await recPromise;
    expect(recResp.status()).toBe(201);
    const recJson = (await recResp.json()) as {
      id: string;
      trackingRef: string;
      status: string;
    };
    expect(recJson.status).toBe("Submitted");

    const recRow = (await serviceRest(
      `/rest/v1/complaints?id=eq.${recJson.id}&select=id,tracking_ref,status,recurrence_of_complaint_id`
    )) as { json: Array<Record<string, unknown>> };
    expect(recRow.json[0]?.recurrence_of_complaint_id).toBe(complaintId);

    updateState((s) => {
      s.recurrenceId = recJson.id;
      s.recurrenceRef = recJson.trackingRef;
      s.evidence.stage7AndRecurrence = {
        closedComplaintId: complaintId,
        recurrenceId: recJson.id,
        recurrenceRef: recJson.trackingRef,
        recurrenceParent: recRow.json[0]?.recurrence_of_complaint_id,
      };
    });

    stuBudget.assertClean();
    await stuCtx.close();
  });
});
