import postgres, { type Sql } from "postgres";

export type AuthProviderType = "email" | "google";

export interface AuthUserRow {
  id: string;
  email: string;
  password_hash: string | null;
  name: string | null;
  avatar_url: string | null;
  auth_provider: string;
  google_sub: string | null;
  email_verified: boolean;
  created_at: string | number;
  updated_at: string | number;
  last_login_at: string | number | null;
}

export interface PublicAuthUser {
  id: string;
  email: string;
  name: string | null;
  avatarUrl: string | null;
  provider: AuthProviderType;
  emailVerified: boolean;
  createdAt: number;
  lastLoginAt: number | null;
}

export function toPublicAuthUser(row: AuthUserRow): PublicAuthUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    avatarUrl: row.avatar_url,
    provider: row.auth_provider === "google" ? "google" : "email",
    emailVerified: Boolean(row.email_verified),
    createdAt: Number(row.created_at),
    lastLoginAt: row.last_login_at != null ? Number(row.last_login_at) : null,
  };
}

const AUTH_DDL_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS auth_users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT,
    name TEXT,
    avatar_url TEXT,
    auth_provider TEXT NOT NULL DEFAULT 'email',
    google_sub TEXT UNIQUE,
    email_verified BOOLEAN NOT NULL DEFAULT FALSE,
    created_at BIGINT NOT NULL,
    updated_at BIGINT NOT NULL,
    last_login_at BIGINT
  )`,
  `CREATE TABLE IF NOT EXISTS auth_sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
    token_hash TEXT UNIQUE NOT NULL,
    expires_at BIGINT NOT NULL,
    created_at BIGINT NOT NULL,
    user_agent TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_auth_sessions_expires ON auth_sessions(expires_at)`,
];

const globalForAuthDb = globalThis as typeof globalThis & {
  __kyroAuthSql?: Sql;
  __kyroAuthSchemaPromise?: Promise<void>;
};

export function isAuthDatabaseConfigured(): boolean {
  const url = process.env.DATABASE_URL?.trim();
  return Boolean(
    url && (url.startsWith("postgres://") || url.startsWith("postgresql://"))
  );
}

function isRemotePostgresUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.hostname !== "localhost" && parsed.hostname !== "127.0.0.1";
  } catch {
    return false;
  }
}

export function getAuthSql(): Sql {
  const url = process.env.DATABASE_URL?.trim();
  if (!url || (!url.startsWith("postgres://") && !url.startsWith("postgresql://"))) {
    throw new Error("AUTH_DB_UNCONFIGURED");
  }
  if (!globalForAuthDb.__kyroAuthSql) {
    globalForAuthDb.__kyroAuthSql = postgres(url, {
      max: 5,
      prepare: false,
      idle_timeout: 20,
      connect_timeout: 10,
      ssl: isRemotePostgresUrl(url) ? "require" : undefined,
    });
  }
  return globalForAuthDb.__kyroAuthSql;
}

export async function ensureAuthSchema(): Promise<Sql> {
  const sql = getAuthSql();
  if (!globalForAuthDb.__kyroAuthSchemaPromise) {
    globalForAuthDb.__kyroAuthSchemaPromise = (async () => {
      for (const ddl of AUTH_DDL_STATEMENTS) {
        await sql.unsafe(ddl);
      }
    })().catch((err) => {
      globalForAuthDb.__kyroAuthSchemaPromise = undefined;
      throw err;
    });
  }
  await globalForAuthDb.__kyroAuthSchemaPromise;
  return sql;
}
