import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const sqlPath = path.resolve(__dirname, "../drizzle/0000_init.sql");

function isRemotePostgresUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.hostname !== "localhost" && parsed.hostname !== "127.0.0.1";
  } catch {
    return false;
  }
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
  if (
    !databaseUrl ||
    (!databaseUrl.startsWith("postgres://") && !databaseUrl.startsWith("postgresql://"))
  ) {
    console.error(
      "ERROR: DATABASE_URL must be set to a postgres:// or postgresql:// connection string."
    );
    process.exit(1);
  }

  const rawSql = readFileSync(sqlPath, "utf8");
  const sql = postgres(databaseUrl, {
    max: 1,
    prepare: false,
    connect_timeout: 15,
    idle_timeout: 10,
    ssl: isRemotePostgresUrl(databaseUrl) ? "require" : undefined,
  });

  try {
    await sql`SELECT 1`;

    // Split on semicolon line endings while preserving multi-line CREATE TABLE blocks
    const statements = rawSql
      .split(/;\s*(?:\r?\n|$)/)
      .map((chunk) =>
        chunk
          .split(/\r?\n/)
          .filter((line) => !line.trim().startsWith("--"))
          .join("\n")
          .trim()
      )
      .filter(Boolean);

    for (const stmt of statements) {
      await sql.unsafe(stmt);
    }

    const [{ count }] = await sql`
      SELECT COUNT(*)::int AS count
      FROM information_schema.tables
      WHERE table_schema = 'public'
    `;
    console.log(
      `Migration complete (${statements.length} DDL statement(s) applied). Public table count: ${count}.`
    );
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((err) => {
  console.error("Migration failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
