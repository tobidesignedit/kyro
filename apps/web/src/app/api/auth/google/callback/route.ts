import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  ensureAuthSchema,
  isAuthDatabaseConfigured,
  type AuthUserRow,
} from "@/lib/auth/db";
import { normalizeEmail } from "@/lib/auth/password";
import {
  OAUTH_STATE_COOKIE_NAME,
  createSession,
  getGoogleOAuthConfig,
  setSessionCookie,
  verifySignedOAuthState,
} from "@/lib/auth/session";

export const dynamic = "force-dynamic";

interface GoogleTokenResponse {
  access_token?: string;
  id_token?: string;
  error?: string;
}

interface GoogleUserInfo {
  sub?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
}

function redirectWithStatus(origin: string, status: "success" | "error", reason?: string) {
  const target = new URL("/", origin);
  target.searchParams.set("auth", status);
  if (reason) target.searchParams.set("reason", reason);
  return NextResponse.redirect(target.toString());
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "") || url.origin;
  const google = getGoogleOAuthConfig(request.url);

  if (!google.configured || !google.clientId || !google.clientSecret || !google.redirectUri) {
    return redirectWithStatus(origin, "error", "google_unconfigured");
  }
  if (!isAuthDatabaseConfigured()) {
    return redirectWithStatus(origin, "error", "db_unconfigured");
  }

  const oauthError = url.searchParams.get("error");
  if (oauthError) {
    return redirectWithStatus(origin, "error", "oauth_denied");
  }

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const cookieStore = await cookies();
  const signedStateCookie = cookieStore.get(OAUTH_STATE_COOKIE_NAME)?.value;

  // Always clear one-time state cookie
  cookieStore.set(OAUTH_STATE_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });

  if (!code || !verifySignedOAuthState(state, signedStateCookie)) {
    return redirectWithStatus(origin, "error", "invalid_state");
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: google.clientId,
        client_secret: google.clientSecret,
        redirect_uri: google.redirectUri,
        grant_type: "authorization_code",
      }),
      cache: "no-store",
    });

    if (!tokenRes.ok) {
      return redirectWithStatus(origin, "error", "token_exchange_failed");
    }

    const tokenData = (await tokenRes.json()) as GoogleTokenResponse;
    if (!tokenData.access_token) {
      return redirectWithStatus(origin, "error", "missing_access_token");
    }

    const profileRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
      cache: "no-store",
    });

    if (!profileRes.ok) {
      return redirectWithStatus(origin, "error", "userinfo_failed");
    }

    const profile = (await profileRes.json()) as GoogleUserInfo;
    if (!profile.sub || !profile.email) {
      return redirectWithStatus(origin, "error", "incomplete_profile");
    }

    const email = normalizeEmail(profile.email);
    const name = profile.name ? profile.name.trim().slice(0, 80) : null;
    const avatarUrl = profile.picture ? profile.picture.slice(0, 500) : null;
    const emailVerified = Boolean(profile.email_verified);
    const now = Date.now();

    const sql = await ensureAuthSchema();
    const bySub = await sql<AuthUserRow[]>`
      SELECT id, email, password_hash, name, avatar_url, auth_provider,
             google_sub, email_verified, created_at, updated_at, last_login_at
      FROM auth_users
      WHERE google_sub = ${profile.sub}
      LIMIT 1
    `;

    let userId: string;
    if (bySub[0]) {
      userId = bySub[0].id;
      await sql`
        UPDATE auth_users
        SET name = COALESCE(${name}, name),
            avatar_url = COALESCE(${avatarUrl}, avatar_url),
            email_verified = ${emailVerified || bySub[0].email_verified},
            last_login_at = ${now},
            updated_at = ${now}
        WHERE id = ${userId}
      `;
    } else {
      const byEmail = await sql<AuthUserRow[]>`
        SELECT id, email, password_hash, name, avatar_url, auth_provider,
               google_sub, email_verified, created_at, updated_at, last_login_at
        FROM auth_users
        WHERE email = ${email}
        LIMIT 1
      `;
      if (byEmail[0]) {
        userId = byEmail[0].id;
        await sql`
          UPDATE auth_users
          SET google_sub = ${profile.sub},
              name = COALESCE(name, ${name}),
              avatar_url = COALESCE(avatar_url, ${avatarUrl}),
              email_verified = ${emailVerified || byEmail[0].email_verified},
              last_login_at = ${now},
              updated_at = ${now}
          WHERE id = ${userId}
        `;
      } else {
        userId = randomUUID();
        await sql`
          INSERT INTO auth_users (
            id, email, password_hash, name, avatar_url, auth_provider,
            google_sub, email_verified, created_at, updated_at, last_login_at
          )
          VALUES (
            ${userId}, ${email}, ${null}, ${name}, ${avatarUrl}, 'google',
            ${profile.sub}, ${emailVerified}, ${now}, ${now}, ${now}
          )
        `;
      }
    }

    const { token } = await createSession(userId, request.headers.get("user-agent"));
    await setSessionCookie(token);

    return redirectWithStatus(origin, "success");
  } catch (err) {
    console.error("[kyro:auth:google:callback]", err);
    return redirectWithStatus(origin, "error", "callback_failed");
  }
}
