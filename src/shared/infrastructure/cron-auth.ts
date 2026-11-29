/**
 * Campus Plus — Timing-Safe CRON_SECRET Verifier (TRD Sec 4)
 * Uses SHA-256 digests + crypto.timingSafeEqual so token length cannot leak via timing.
 */

import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { ApplicationError } from "@/shared/application";
import { getCronConfig, type EnvLookup } from "./env";

function extractProvidedCronToken(headers: Headers): string | null {
  const authHeader = headers.get("authorization");
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token.length > 0) return token;
  }
  const customHeader = headers.get("x-cron-secret");
  if (customHeader && customHeader.trim().length > 0) {
    return customHeader.trim();
  }
  return null;
}

export function assertValidCronSecret(
  headers: Headers,
  env: EnvLookup = process.env
): void {
  let expectedSecret: string;
  try {
    expectedSecret = getCronConfig(env).cronSecret;
  } catch {
    throw new ApplicationError(
      "UNAUTHENTICATED",
      "Cron authentication is unavailable.",
      401
    );
  }

  const provided = extractProvidedCronToken(headers);
  if (!provided) {
    throw new ApplicationError(
      "UNAUTHENTICATED",
      "Missing cron authorization credentials.",
      401
    );
  }

  const expectedDigest = createHash("sha256").update(expectedSecret, "utf8").digest();
  const providedDigest = createHash("sha256").update(provided, "utf8").digest();

  if (!timingSafeEqual(expectedDigest, providedDigest)) {
    throw new ApplicationError(
      "UNAUTHENTICATED",
      "Invalid cron authorization credentials.",
      401
    );
  }
}
