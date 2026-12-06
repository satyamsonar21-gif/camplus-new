import fs from "node:fs";
import path from "node:path";
import { expect, type Page } from "@playwright/test";

export const BASE_URL = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3000";
export const SCREENSHOTS_DIR = path.resolve(process.cwd(), "e2e-screenshots");

export const CANARY_SECRET = "CANARY_ELITE_SECRET_8821";

export const DEPTS = {
  COMP: "8a51dbde-6a0e-439c-b967-fbfa730adb00",
  IT: "375de552-2b01-4943-92af-340cd12c1016",
} as const;

export const CATS = {
  LAB_INFRA: "57e7847d-6303-455b-b82b-187a251f8f33",
  LIB_IT: "4fa53b0f-fd67-4e6b-8714-c59fae600a1c",
} as const;

export const VALID_PNG_BYTES = Buffer.from(
  "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489" +
    "0000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082",
  "hex"
);

export const FAKE_PNG_BYTES = Buffer.from(
  "MZ<script>alert(1)</script>FAKEPNG_NOT_A_REAL_PNG"
);

export interface TestAccount {
  readonly key: string;
  readonly email: string;
  readonly fullName: string;
  readonly institutionalCode: string;
  readonly accountStatus: string;
  readonly role: string | null;
  readonly departmentId: string | null;
  readonly userId: string;
}

export interface AccountsBundle {
  readonly sharedPassword: string;
  readonly accounts: Record<string, TestAccount>;
}

export interface SharedRunState {
  complaint1Id?: string;
  trackingRef1?: string;
  attachment1Id?: string;
  recurrenceId?: string;
  recurrenceRef?: string;
  unassignedCompId?: string;
  unassignedCompRef?: string;
  itComplaintId?: string;
  itComplaintRef?: string;
  uploadedStoragePaths: string[];
  evidence: Record<string, unknown>;
}

export function loadEnv(): Record<string, string> {
  const envPath = path.resolve(process.cwd(), ".env.local");
  const out: Record<string, string> = {};
  if (!fs.existsSync(envPath)) return out;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!match) continue;
    const key = match[1];
    let val = (match[2] ?? "").trim();
    if (!key) continue;
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

export function getAccountsFilePath(): string {
  return (
    process.env.E2E_ACCOUNTS_FILE ??
    "C:\\Users\\HP\\.gemini\\antigravity\\brain\\11320a7d-cd52-40ed-af15-a719215efa1f\\scratch\\pw-runner\\accounts.secret.json"
  );
}

export function loadAccounts(): AccountsBundle {
  const filePath = getAccountsFilePath();
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing accounts file at ${filePath}`);
  }
  return JSON.parse(fs.readFileSync(filePath, "utf8")) as AccountsBundle;
}

export function getAccount(bundle: AccountsBundle, key: string): TestAccount {
  const acc = bundle.accounts[key];
  if (!acc) {
    throw new Error(`Missing account spec for key=${key}`);
  }
  return acc;
}

export function getStateFilePath(): string {
  return (
    process.env.E2E_STATE_FILE ??
    "C:\\Users\\HP\\.gemini\\antigravity\\brain\\11320a7d-cd52-40ed-af15-a719215efa1f\\scratch\\pw-runner\\elite-e2e-state.json"
  );
}

export function readState(): SharedRunState {
  const stateFile = getStateFilePath();
  if (!fs.existsSync(stateFile)) {
    return { uploadedStoragePaths: [], evidence: {} };
  }
  return JSON.parse(fs.readFileSync(stateFile, "utf8")) as SharedRunState;
}

export function writeState(state: SharedRunState): void {
  const stateFile = getStateFilePath();
  fs.mkdirSync(path.dirname(stateFile), { recursive: true });
  fs.writeFileSync(stateFile, JSON.stringify(state, null, 2), "utf8");
}

export function updateState(
  updater: (current: SharedRunState) => void
): SharedRunState {
  const current = readState();
  updater(current);
  writeState(current);
  return current;
}

export function redact(input: unknown): string {
  const raw = typeof input === "string" ? input : JSON.stringify(input ?? "");
  return raw
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer <REDACTED>")
    .replace(/token=[A-Za-z0-9._~+/=-]+/gi, "token=<REDACTED>")
    .replace(/sb-[a-z0-9-]+-auth-token[^;\s]*/gi, "<REDACTED_COOKIE>")
    .slice(0, 500);
}

export interface ErrorBudgetOptions {
  readonly allowConsoleErrorPatterns?: readonly RegExp[];
  readonly allowFailedUrlPatterns?: readonly RegExp[];
}

export interface ErrorBudgetTracker {
  readonly pageErrors: string[];
  readonly consoleErrors: string[];
  readonly http500s: string[];
  readonly brokenAssets: string[];
  assertClean: () => void;
}

export function attachErrorBudget(
  page: Page,
  label: string,
  options: ErrorBudgetOptions = {}
): ErrorBudgetTracker {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  const http500s: string[] = [];
  const brokenAssets: string[] = [];

  page.on("pageerror", (err) => {
    pageErrors.push(`[${label}] ${page.url()} :: ${err.message}`);
  });

  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const text = msg.text();
    const allowed = options.allowConsoleErrorPatterns?.some((re) =>
      re.test(text)
    );
    if (!allowed) {
      consoleErrors.push(`[${label}] ${page.url()} :: ${text}`);
    }
  });

  page.on("response", (res) => {
    const url = res.url();
    const status = res.status();
    if (!url.startsWith(BASE_URL)) return;

    if (status >= 500) {
      http500s.push(`[${label}] HTTP ${status} ${url}`);
      return;
    }

    const resourceType = res.request().resourceType();
    const isAssetOrDoc =
      status === 404 ||
      (status >= 400 &&
        ["script", "stylesheet", "image", "font", "document"].includes(
          resourceType
        ));
    if (isAssetOrDoc) {
      const allowed = options.allowFailedUrlPatterns?.some((re) => re.test(url));
      if (!allowed) {
        brokenAssets.push(
          `[${label}] HTTP ${status} (${resourceType}) ${url}`
        );
      }
    }
  });

  return {
    pageErrors,
    consoleErrors,
    http500s,
    brokenAssets,
    assertClean() {
      expect(pageErrors, `Uncaught pageerrors (${label})`).toEqual([]);
      expect(consoleErrors, `Unexpected console.error (${label})`).toEqual([]);
      expect(http500s, `HTTP >= 500 responses (${label})`).toEqual([]);
      expect(brokenAssets, `404/broken asset responses (${label})`).toEqual([]);
    },
  };
}

export async function assertNoOverflowAndBrokenImages(
  page: Page,
  contextLabel: string,
  options: { readonly soft?: boolean } = {}
): Promise<{ scrollWidth: number; innerWidth: number; brokenImages: number }> {
  const check = await page.evaluate(() => {
    const scrollWidth = document.documentElement.scrollWidth;
    const innerWidth = window.innerWidth;
    const brokenImages = Array.from(document.images)
      .filter((img) => img.complete && img.naturalWidth === 0)
      .map((img) => img.src);
    return { scrollWidth, innerWidth, brokenImages };
  });

  const assertFn = options.soft ? expect.soft : expect;
  assertFn(
    check.scrollWidth,
    `Horizontal overflow on ${contextLabel}: scrollWidth=${check.scrollWidth} > innerWidth=${check.innerWidth}`
  ).toBeLessThanOrEqual(check.innerWidth);
  assertFn(
    check.brokenImages,
    `Broken <img> elements on ${contextLabel}`
  ).toEqual([]);

  return {
    scrollWidth: check.scrollWidth,
    innerWidth: check.innerWidth,
    brokenImages: check.brokenImages.length,
  };
}

export async function saveScreenshot(page: Page, filename: string): Promise<string> {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
  const target = path.join(SCREENSHOTS_DIR, filename);
  await page.screenshot({ path: target, fullPage: true });
  return target;
}

export async function uiLogin(
  page: Page,
  email: string,
  password: string,
  options: { expectRedirect?: boolean } = {}
): Promise<number> {
  const { expectRedirect = true } = options;
  await page.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);

  const loginRespPromise = page.waitForResponse(
    (r) => r.url().includes("/api/auth/login") && r.request().method() === "POST"
  );
  await page.locator('button[type="submit"]').click();
  const loginResp = await loginRespPromise;

  if (expectRedirect && loginResp.ok()) {
    await page.waitForURL((u) => new URL(u).pathname !== "/login", {
      timeout: 20_000,
    });
    await page.waitForLoadState("networkidle");
    const pathname = new URL(page.url()).pathname;
    if (pathname !== "/pending-approval") {
      await page
        .locator("main#main-content h1")
        .first()
        .waitFor({ state: "visible", timeout: 15_000 });
    }
  } else {
    await page.waitForTimeout(400);
  }

  return loginResp.status();
}

export class HttpCookieClient {
  private readonly cookies = new Map<string, string>();

  constructor(readonly label: string) {}

  private applySetCookies(headers: Headers): void {
    const rawList =
      typeof headers.getSetCookie === "function" ? headers.getSetCookie() : [];
    for (const raw of rawList) {
      const [pair, ...attrs] = raw.split(";").map((s) => s.trim());
      if (!pair) continue;
      const eqIdx = pair.indexOf("=");
      if (eqIdx <= 0) continue;
      const k = pair.slice(0, eqIdx);
      const v = pair.slice(eqIdx + 1);
      const maxAgeAttr = attrs.find((a) => /^max-age=/i.test(a));
      const maxAge = maxAgeAttr ? Number(maxAgeAttr.split("=")[1]) : null;
      if (v === "" || (maxAge !== null && maxAge <= 0)) {
        this.cookies.delete(k);
      } else {
        this.cookies.set(k, v);
      }
    }
  }

  cookieHeader(): string | undefined {
    if (this.cookies.size === 0) return undefined;
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join("; ");
  }

  async req(
    pathOrUrl: string,
    init: RequestInit = {}
  ): Promise<{
    status: number;
    headers: Headers;
    location: string | null;
    cacheControl: string | null;
    text: string;
    json: Record<string, unknown> | null;
  }> {
    const url = pathOrUrl.startsWith("http")
      ? pathOrUrl
      : `${BASE_URL}${pathOrUrl}`;
    const headers = new Headers(init.headers);
    if (url.startsWith(BASE_URL)) {
      const ch = this.cookieHeader();
      if (ch) headers.set("Cookie", ch);
    }
    const res = await fetch(url, {
      ...init,
      headers,
      redirect: init.redirect ?? "manual",
    });
    if (url.startsWith(BASE_URL)) {
      this.applySetCookies(res.headers);
    }
    const text = await res.text();
    let json: Record<string, unknown> | null = null;
    try {
      json = text ? (JSON.parse(text) as Record<string, unknown>) : null;
    } catch {
      json = null;
    }
    return {
      status: res.status,
      headers: res.headers,
      location: res.headers.get("location"),
      cacheControl: res.headers.get("cache-control"),
      text,
      json,
    };
  }

  async login(email: string, password: string): Promise<number> {
    const res = await this.req("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    return res.status;
  }
}

export async function serviceRest(
  relPath: string,
  options: RequestInit = {}
): Promise<{ status: number; ok: boolean; json: unknown; text: string }> {
  const env = loadEnv();
  const supaUrl = env.NEXT_PUBLIC_SUPABASE_URL || env.SUPABASE_URL;
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supaUrl || !serviceKey) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
  }
  const headers = new Headers(options.headers);
  headers.set("apikey", serviceKey);
  headers.set("Authorization", `Bearer ${serviceKey}`);
  if (!headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${supaUrl}${relPath}`, {
    ...options,
    headers,
  });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: res.status, ok: res.ok, json, text };
}

export async function getSupabaseJwt(
  email: string,
  password: string
): Promise<string> {
  const env = loadEnv();
  const supaUrl = env.NEXT_PUBLIC_SUPABASE_URL || env.SUPABASE_URL;
  const anonKey =
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    env.SUPABASE_ANON_KEY ||
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supaUrl || !anonKey) {
    throw new Error("Missing SUPABASE_URL or ANON_KEY in .env.local");
  }
  const res = await fetch(`${supaUrl}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: {
      apikey: anonKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email, password }),
  });
  const data = (await res.json()) as { access_token?: string };
  if (!res.ok || !data.access_token) {
    throw new Error(`Supabase password grant failed for ${email}: HTTP ${res.status}`);
  }
  return data.access_token;
}
