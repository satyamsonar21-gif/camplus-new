import { NextResponse } from "next/server";

export const OAUTH_STATE_COOKIE_NAME = "campus_oauth_state";
export const OAUTH_STATE_COOKIE_PATH = "/auth/callback";
export const OAUTH_STATE_MAX_AGE_SECONDS = 600;

export function setOAuthStateCookie(
  response: NextResponse,
  state: string,
  secure: boolean
): void {
  response.cookies.set(OAUTH_STATE_COOKIE_NAME, state, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: OAUTH_STATE_COOKIE_PATH,
    maxAge: OAUTH_STATE_MAX_AGE_SECONDS,
  });
}

export function clearOAuthStateCookie(
  response: NextResponse,
  secure: boolean
): void {
  response.cookies.set(OAUTH_STATE_COOKIE_NAME, "", {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: OAUTH_STATE_COOKIE_PATH,
    maxAge: 0,
  });
}
