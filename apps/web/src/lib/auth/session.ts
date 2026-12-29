import {
  createHash,
  createHmac,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import { cookies } from "next/headers";
import {
  ensureAuthSchema,
  isAuthDatabaseConfigured,
  toPublicAuthUser,
  type AuthUserRow,
  type PublicAuthUser,
} from "./db";

export const SESSION_COOKIE_NAME = "kyro_session";
export const OAUTH_STATE_COOKIE_NAME = "kyro_oauth_state";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days
export const OAUTH_STATE_TTL_SECONDS = 60 * 10; // 10 minutes

export function isAuthSecretConfigured(): boolean {
  return Boolean(process.env.AUTH_SECRET?.trim() || process.env.NEXTAUTH_SECRET?.trim());
}

function getAuthSecret(): string {
  const envSecret = process.env.AUTH_SECRET?.trim() || process.env.NEXTAUTH_SECRET?.trim();
  if (envSecret) return envSecret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET_UNCONFIGURED");
  }
  return "kyro-local-dev-ephemeral-secret-change-in-production";
}

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(
  userId: string,
  userAgent?: string | null
): Promise<{ token: string; expiresAt: number }> {
  const sql = await ensureAuthSchema();
  const token = randomBytes(32).toString("base64url");
  const tokenHash = hashSessionToken(token);
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_SECONDS * 1000;

  await sql`
    INSERT INTO auth_sessions (id, user_id, token_hash, expires_at, created_at, user_agent)
    VALUES (${randomUUID()}, ${userId}, ${tokenHash}, ${expiresAt}, ${now}, ${userAgent ? userAgent.slice(0, 240) : null})
  `;

  return { token, expiresAt };
}

export async function setSessionCookie(token: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function getSessionUser(): Promise<PublicAuthUser | null> {
  if (!isAuthDatabaseConfigured()) return null;

  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token || token.length < 16) return null;

  const tokenHash = hashSessionToken(token);
  const now = Date.now();

  try {
    const sql = await ensureAuthSchema();
    const rows = await sql<AuthUserRow[]>`
      SELECT u.id, u.email, u.password_hash, u.name, u.avatar_url,
             u.auth_provider, u.google_sub, u.email_verified,
             u.created_at, u.updated_at, u.last_login_at
      FROM auth_sessions s
      INNER JOIN auth_users u ON u.id = s.user_id
      WHERE s.token_hash = ${tokenHash} AND s.expires_at > ${now}
      LIMIT 1
    `;
    const row = rows[0];
    return row ? toPublicAuthUser(row) : null;
  } catch {
    return null;
  }
}

export async function destroyCurrentSession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (token && isAuthDatabaseConfigured()) {
    try {
      const sql = await ensureAuthSchema();
      const tokenHash = hashSessionToken(token);
      await sql`DELETE FROM auth_sessions WHERE token_hash = ${tokenHash}`;
    } catch {
      // Best-effort cleanup before clearing cookie
    }
  }
  await clearSessionCookie();
}

export function createSignedOAuthState(): { state: string; signedCookieValue: string } {
  const state = randomBytes(24).toString("base64url");
  const sig = createHmac("sha256", getAuthSecret()).update(state).digest("base64url");
  return { state, signedCookieValue: `${state}.${sig}` };
}

export function verifySignedOAuthState(
  stateFromQuery: string | null,
  signedCookieValue: string | undefined
): boolean {
  if (!stateFromQuery || !signedCookieValue) return false;
  const parts = signedCookieValue.split(".");
  if (parts.length !== 2) return false;
  const [cookieState, cookieSig] = parts;
  if (!cookieState || !cookieSig) return false;
  if (cookieState !== stateFromQuery) return false;

  try {
    const expectedSig = createHmac("sha256", getAuthSecret())
      .update(cookieState)
      .digest("base64url");
    const a = Buffer.from(cookieSig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function getGoogleOAuthConfig(requestUrl?: string): {
  configured: boolean;
  clientId: string | null;
  clientSecret: string | null;
  redirectUri: string | null;
} {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() || null;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || null;

  let origin = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "") || "";
  if (!origin && requestUrl) {
    try {
      origin = new URL(requestUrl).origin;
    } catch {
      origin = "";
    }
  }
  const redirectUri = origin ? `${origin}/api/auth/google/callback` : null;

  return {
    configured: Boolean(clientId && clientSecret && redirectUri),
    clientId,
    clientSecret,
    redirectUri,
  };
}
