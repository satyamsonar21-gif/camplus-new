import { cookies } from "next/headers";

/**
 * Checks whether the incoming request includes any Supabase Auth cookie (`sb-*`).
 * Lets public SSR pages skip container instantiation and remote Auth calls
 * when serving anonymous visitors, while falling back to `true` outside a
 * request context (e.g. unit test renders).
 */
export async function hasSupabaseAuthSessionCookie(): Promise<boolean> {
  try {
    const cookieStore = await cookies();
    return cookieStore.getAll().some((cookie) => cookie.name.startsWith("sb-"));
  } catch {
    return true;
  }
}
