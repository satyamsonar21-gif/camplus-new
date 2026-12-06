import { expect, test } from "@playwright/test";
import {
  BASE_URL,
  DEPTS,
  HttpCookieClient,
  attachErrorBudget,
  getAccount,
  loadAccounts,
  readState,
  saveScreenshot,
  uiLogin,
  updateState,
} from "./helpers";

test.describe("[Stage 6] HOD Workflow — Forwarding & Department Analytics", () => {
  test("HOD (COMP) forwards COMP -> IT cleanly & verifies /hod/analytics k=5 suppression + exports", async ({
    page,
  }) => {
    const bundle = loadAccounts();
    const state = readState();
    const complaintId = state.complaint1Id!;
    const trackingRef = state.trackingRef1!;
    const hod = getAccount(bundle, "hodComp");
    const budget = attachErrorBudget(page, "stage6-hod-forward-analytics");

    await page.setViewportSize({ width: 1440, height: 900 });
    await uiLogin(page, hod.email, bundle.sharedPassword);

    // Verify HOD dashboard KPIs & queue
    await expect(page.locator("h1")).toContainText("Department Oversight Dashboard");
    await expect(page.locator("main")).toContainText(trackingRef);

    // Open complaint and forward COMP -> IT
    await page.goto(`${BASE_URL}/hod/complaints/${complaintId}`, {
      waitUntil: "networkidle",
    });
    await page.locator("#forward-dept-select").selectOption(DEPTS.IT);
    await page
      .locator("#forward-reason-input")
      .fill("Room 204 AV matrix controller is managed by IT Services.");
    await page.getByRole("button", { name: /^Forward Complaint$/i }).click();

    const dialog = page.locator('[role="dialog"][aria-modal="true"]');
    await expect(dialog).toBeVisible();
    const fwdPromise = page.waitForResponse(
      (r) =>
        r.url().includes(`/api/complaints/${complaintId}/forwards`) &&
        r.request().method() === "POST"
    );
    await page.getByRole("button", { name: /^Confirm Forward$/i }).click();
    const fwdResp = await fwdPromise;
    expect(fwdResp.status()).toBe(200);
    const fwdJson = (await fwdResp.json()) as {
      status: string;
      departmentId: string;
      version: number;
    };
    expect(fwdJson.status).toBe("Forwarded");
    expect(fwdJson.departmentId).toBe(DEPTS.IT);
    await expect(
      page.locator("text=Complaint forwarded to target department.")
    ).toBeVisible();
    await saveScreenshot(page, "stage6-hod-forwarded.png");

    // Department Analytics + k-anonymity badges + CSV/JSON exports
    await page.goto(`${BASE_URL}/hod/analytics`, { waitUntil: "networkidle" });
    await expect(page.locator("h1")).toContainText(/Analytics/i);
    await expect(page.locator("main")).toContainText(/Suppressed \(< 5\)/i);
    await saveScreenshot(page, "stage6-hod-analytics.png");

    const hodApi = new HttpCookieClient("stage6-hod-analytics");
    expect(await hodApi.login(hod.email, bundle.sharedPassword)).toBe(200);
    const sumRes = await hodApi.req("/api/analytics/summary");
    expect(sumRes.status).toBe(200);
    const csvRes = await hodApi.req("/api/analytics/export?format=csv");
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers.get("content-type") ?? "").toContain("text/csv");
    const jsonRes = await hodApi.req("/api/analytics/export?format=json");
    expect(jsonRes.status).toBe(200);

    updateState((s) => {
      s.evidence.stage6Forward = {
        complaintId,
        forwardedTo: DEPTS.IT,
        statusAfterForward: fwdJson.status,
        version: fwdJson.version,
        hodAnalyticsCsvStatus: csvRes.status,
        hodAnalyticsJsonStatus: jsonRes.status,
      };
    });

    budget.assertClean();
  });
});
