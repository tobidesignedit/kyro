import { NextResponse } from "next/server";
import {
  ensureAuthSchema,
  isAuthDatabaseConfigured,
  toPublicAuthUser,
  type AuthUserRow,
} from "@/lib/auth/db";
import { normalizeEmail, validateEmail, verifyPassword } from "@/lib/auth/password";
import { checkRateLimit, getClientIp } from "@/lib/auth/rate-limit";
import { createSession, setSessionCookie } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

const SIGNIN_IP_LIMIT = 20;
const SIGNIN_EMAIL_LIMIT = 10;
const SIGNIN_WINDOW_MS = 15 * 60 * 1000;

export async function POST(request: Request) {
  if (!isAuthDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Email sign-in is unavailable because Postgres is not configured." },
      { status: 503 }
    );
  }

  const ip = getClientIp(request);
  const ipRate = checkRateLimit(`signin:ip:${ip}`, SIGNIN_IP_LIMIT, SIGNIN_WINDOW_MS);
  if (!ipRate.allowed) {
    return NextResponse.json(
      { error: `Too many sign-in attempts. Try again in ${ipRate.retryAfterSeconds}s.` },
      {
        status: 429,
        headers: { "Retry-After": String(ipRate.retryAfterSeconds) },
      }
    );
  }

  let body: { email?: unknown; password?: unknown };
  try {
    body = (await request.json()) as { email?: unknown; password?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const emailErr = validateEmail(typeof body.email === "string" ? body.email : "");
  if (emailErr) {
    return NextResponse.json({ error: emailErr }, { status: 400 });
  }
  const password = typeof body.password === "string" ? body.password : "";
  if (!password) {
    return NextResponse.json({ error: "Password is required." }, { status: 400 });
  }

  const email = normalizeEmail(body.email as string);
  const emailRate = checkRateLimit(
    `signin:email:${email}`,
    SIGNIN_EMAIL_LIMIT,
    SIGNIN_WINDOW_MS
  );
  if (!emailRate.allowed) {
    return NextResponse.json(
      { error: `Too many attempts for this email. Try again in ${emailRate.retryAfterSeconds}s.` },
      {
        status: 429,
        headers: { "Retry-After": String(emailRate.retryAfterSeconds) },
      }
    );
  }

  try {
    const sql = await ensureAuthSchema();
    const rows = await sql<AuthUserRow[]>`
      SELECT id, email, password_hash, name, avatar_url, auth_provider,
             google_sub, email_verified, created_at, updated_at, last_login_at
      FROM auth_users
      WHERE email = ${email}
      LIMIT 1
    `;
    const userRow = rows[0];
    if (!userRow) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    if (!userRow.password_hash) {
      return NextResponse.json(
        {
          error:
            userRow.auth_provider === "google"
              ? "This account uses Google sign-in. Please continue with Google."
              : "Invalid email or password.",
        },
        { status: 401 }
      );
    }

    const ok = await verifyPassword(password, userRow.password_hash);
    if (!ok) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const now = Date.now();
    await sql`
      UPDATE auth_users SET last_login_at = ${now}, updated_at = ${now}
      WHERE id = ${userRow.id}
    `;

    const { token } = await createSession(userRow.id, request.headers.get("user-agent"));
    await setSessionCookie(token);

    return NextResponse.json(
      {
        ok: true,
        user: toPublicAuthUser({ ...userRow, last_login_at: now }),
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("[kyro:auth:signin]", err);
    return NextResponse.json(
      { error: "Could not sign in right now. Please try again." },
      { status: 500 }
    );
  }
}
