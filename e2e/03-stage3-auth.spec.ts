import { expect, test } from "@playwright/test";
import {
  BASE_URL,
  HttpCookieClient,
  attachErrorBudget,
  getAccount,
  loadAccounts,
  saveScreenshot,
  uiLogin,
} from "./helpers";

test.describe("[Stage 3] Authentication, Sessions, OAuth Fallback & Onboarding", () => {
  test("Unauthenticated portal visits redirect to /login & protected API returns 401 no-store", async ({
    page,
  }) => {
    const budget = attachErrorBudget(page, "stage3-unauth");

    for (const route of [
      "/student",
      "/faculty",
      "/hod",
      "/director",
      "/management",
    ]) {
      await page.goto(`${BASE_URL}${route}`, { waitUntil: "networkidle" });
      expect(new URL(page.url()).pathname).toBe("/login");
    }

    const client = new HttpCookieClient("stage3-unauth");
    const apiRes = await client.req("/api/complaints");
    expect(apiRes.status).toBe(401);
    expect(apiRes.cacheControl ?? "").toContain("no-store");
    expect(apiRes.cacheControl ?? "").toContain("private");

    budget.assertClean();
  });

  test("Invalid password shows inline error alert on /login", async ({ page }) => {
    const bundle = loadAccounts();
    const student = getAccount(bundle, "studentA");
    const budget = attachErrorBudget(page, "stage3-invalid-login", {
      allowConsoleErrorPatterns: [/status of 401/i],
    });

    const status = await uiLogin(page, student.email, "WrongPassword!999", {
      expectRedirect: false,
    });
    expect(status).toBe(401);
    expect(new URL(page.url()).pathname).toBe("/login");

    const alert = page.locator('[role="alert"]').first();
    await expect(alert).toBeVisible();
    expect((await alert.innerText()).trim().length).toBeGreaterThan(0);

    budget.assertClean();
  });

  test("Disabled Google OAuth route returns 307 -> /login?error=google_oauth_unavailable + friendly banner", async ({
    page,
  }) => {
    const budget = attachErrorBudget(page, "stage3-oauth-fallback");

    const rawRes = await fetch(`${BASE_URL}/api/auth/oauth/google`, {
      redirect: "manual",
    });
    expect(rawRes.status).toBe(307);
    expect(rawRes.headers.get("location")).toContain(
      "/login?error=google_oauth_unavailable"
    );

    await page.goto(`${BASE_URL}/api/auth/oauth/google`, {
      waitUntil: "networkidle",
    });
    expect(new URL(page.url()).pathname).toBe("/login");
    expect(new URL(page.url()).searchParams.get("error")).toBe(
      "google_oauth_unavailable"
    );
    await expect(
      page.locator('[role="status"]').filter({ hasText: "Google SSO unavailable" })
    ).toBeVisible();

    await saveScreenshot(page, "stage3-oauth-fallback.png");
    budget.assertClean();
  });

  test("Pending user lands on /pending-approval & gets 403 on protected APIs", async ({
    page,
  }) => {
    const bundle = loadAccounts();
    const pending = getAccount(bundle, "pending");
    const budget = attachErrorBudget(page, "stage3-pending-user");

    const loginStatus = await uiLogin(
      page,
      pending.email,
      bundle.sharedPassword
    );
    expect(loginStatus).toBe(200);
    expect(new URL(page.url()).pathname).toBe("/pending-approval");
    await expect(page.locator("h1")).toContainText("Access Pending Approval");
    await saveScreenshot(page, "stage3-pending-approval.png");

    const client = new HttpCookieClient("stage3-pending");
    expect(await client.login(pending.email, bundle.sharedPassword)).toBe(200);
    const getRes = await client.req("/api/complaints");
    expect(getRes.status).toBe(403);

    budget.assertClean();
  });

  test("All 5 active roles authenticate via /login and land on exact portal + Sign Out invalidates session", async ({
    browser,
  }) => {
    const bundle = loadAccounts();
    const roles = [
      { key: "studentA", path: "/student" },
      { key: "facultyComp", path: "/faculty" },
      { key: "hodComp", path: "/hod" },
      { key: "director", path: "/director" },
      { key: "management", path: "/management" },
    ] as const;

    for (const r of roles) {
      const ctx = await browser.newContext({
        viewport: { width: 1440, height: 900 },
      });
      const page = await ctx.newPage();
      const budget = attachErrorBudget(page, `stage3-login-${r.key}`);
      const acc = getAccount(bundle, r.key);

      const loginStatus = await uiLogin(page, acc.email, bundle.sharedPassword);
      expect(loginStatus).toBe(200);
      expect(new URL(page.url()).pathname).toBe(r.path);
      await saveScreenshot(page, `stage3-portal-${r.key}.png`);

      if (r.key === "studentA") {
        // Test UI Sign Out invalidation
        const signOutPromise = page.waitForResponse(
          (res) =>
            res.url().includes("/api/auth/signout") &&
            res.request().method() === "POST"
        );
        await page.getByRole("button", { name: /^Sign Out$/i }).click();
        const signOutRes = await signOutPromise;
        expect(signOutRes.status()).toBe(200);
        await page.waitForURL("**/login", { timeout: 15_000 });

        await page.goto(`${BASE_URL}/student`, { waitUntil: "networkidle" });
        expect(new URL(page.url()).pathname).toBe("/login");
      }

      budget.assertClean();
      await ctx.close();
    }

    // API signout test: subsequent GET /api/complaints returns 401 with Cache-Control: no-store, private
    const student = getAccount(bundle, "studentA");
    const client = new HttpCookieClient("stage3-api-signout");
    expect(await client.login(student.email, bundle.sharedPassword)).toBe(200);
    expect((await client.req("/api/complaints")).status).toBe(200);
    const outRes = await client.req("/api/auth/signout", { method: "POST" });
    expect(outRes.status).toBe(200);
    const afterRes = await client.req("/api/complaints");
    expect(afterRes.status).toBe(401);
    expect(afterRes.cacheControl ?? "").toContain("no-store");
    expect(afterRes.cacheControl ?? "").toContain("private");
  });
});
