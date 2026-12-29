import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import {
  ensureAuthSchema,
  isAuthDatabaseConfigured,
  toPublicAuthUser,
  type AuthUserRow,
} from "@/lib/auth/db";
import {
  hashPassword,
  normalizeEmail,
  validateEmail,
  validatePassword,
} from "@/lib/auth/password";
import { checkRateLimit, getClientIp } from "@/lib/auth/rate-limit";
import { createSession, setSessionCookie } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

const SIGNUP_IP_LIMIT = 10;
const SIGNUP_WINDOW_MS = 15 * 60 * 1000;

export async function POST(request: Request) {
  if (!isAuthDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Email sign-up is unavailable because Postgres is not configured." },
      { status: 503 }
    );
  }

  const ip = getClientIp(request);
  const rate = checkRateLimit(`signup:ip:${ip}`, SIGNUP_IP_LIMIT, SIGNUP_WINDOW_MS);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Too many sign-up attempts. Try again in ${rate.retryAfterSeconds}s.` },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      }
    );
  }

  let body: { email?: unknown; password?: unknown; name?: unknown };
  try {
    body = (await request.json()) as { email?: unknown; password?: unknown; name?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const emailErr = validateEmail(typeof body.email === "string" ? body.email : "");
  if (emailErr) {
    return NextResponse.json({ error: emailErr }, { status: 400 });
  }
  const passwordErr = validatePassword(typeof body.password === "string" ? body.password : "");
  if (passwordErr) {
    return NextResponse.json({ error: passwordErr }, { status: 400 });
  }

  const email = normalizeEmail(body.email as string);
  const password = body.password as string;
  const rawName = typeof body.name === "string" ? body.name.trim() : "";
  const name = rawName ? rawName.slice(0, 80) : null;

  try {
    const sql = await ensureAuthSchema();
    const existing = await sql<{ id: string }[]>`
      SELECT id FROM auth_users WHERE email = ${email} LIMIT 1
    `;
    if (existing.length > 0) {
      return NextResponse.json(
        { error: "An account with that email already exists. Try signing in instead." },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(password);
    const id = randomUUID();
    const now = Date.now();

    const rows = await sql<AuthUserRow[]>`
      INSERT INTO auth_users (
        id, email, password_hash, name, avatar_url, auth_provider,
        google_sub, email_verified, created_at, updated_at, last_login_at
      )
      VALUES (
        ${id}, ${email}, ${passwordHash}, ${name}, ${null}, 'email',
        ${null}, ${false}, ${now}, ${now}, ${now}
      )
      RETURNING id, email, password_hash, name, avatar_url, auth_provider,
                google_sub, email_verified, created_at, updated_at, last_login_at
    `;

    const userRow = rows[0];
    if (!userRow) {
      return NextResponse.json({ error: "Failed to create account." }, { status: 500 });
    }

    const { token } = await createSession(userRow.id, request.headers.get("user-agent"));
    await setSessionCookie(token);

    return NextResponse.json(
      { ok: true, user: toPublicAuthUser(userRow) },
      { status: 201 }
    );
  } catch (err) {
    const pgCode = (err as { code?: string })?.code;
    if (pgCode === "23505") {
      return NextResponse.json(
        { error: "An account with that email already exists. Try signing in instead." },
        { status: 409 }
      );
    }
    console.error("[kyro:auth:signup]", err);
    return NextResponse.json(
      { error: "Could not create account right now. Please try again." },
      { status: 500 }
    );
  }
}
