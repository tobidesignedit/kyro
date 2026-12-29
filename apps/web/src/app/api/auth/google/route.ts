import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { isAuthDatabaseConfigured } from "@/lib/auth/db";
import {
  OAUTH_STATE_COOKIE_NAME,
  OAUTH_STATE_TTL_SECONDS,
  createSignedOAuthState,
  getGoogleOAuthConfig,
  isAuthSecretConfigured,
} from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const google = getGoogleOAuthConfig(request.url);
  if (!google.configured || !google.clientId || !google.redirectUri) {
    return NextResponse.json(
      {
        error:
          "Google OAuth is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Vercel environment variables.",
        configured: false,
        redirectUri: google.redirectUri,
      },
      { status: 503 }
    );
  }
  if (!isAuthDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured for account sessions." },
      { status: 503 }
    );
  }
  if (process.env.NODE_ENV === "production" && !isAuthSecretConfigured()) {
    return NextResponse.json(
      { error: "AUTH_SECRET is not configured." },
      { status: 503 }
    );
  }

  const { state, signedCookieValue } = createSignedOAuthState();
  const cookieStore = await cookies();
  cookieStore.set(OAUTH_STATE_COOKIE_NAME, signedCookieValue, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: OAUTH_STATE_TTL_SECONDS,
  });

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", google.clientId);
  authUrl.searchParams.set("redirect_uri", google.redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("prompt", "select_account");

  return NextResponse.redirect(authUrl.toString());
}
