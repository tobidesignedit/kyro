import { NextRequest, NextResponse } from "next/server";
import { syncIndexer } from "@/lib/db";

export const dynamic = "force-dynamic";

const SYNC_COOLDOWN_MS = 5_000;
let lastSyncAt = 0;

function isAuthorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim() || process.env.SYNC_SECRET?.trim();
  if (!secret) return true;
  const auth = req.headers.get("authorization")?.trim();
  return auth === `Bearer ${secret}`;
}

async function handleSync(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = Date.now();
  if (now - lastSyncAt < SYNC_COOLDOWN_MS) {
    return NextResponse.json(
      {
        synced: false,
        mode: "preview",
        chainId: null,
        fromBlock: null,
        toBlock: null,
        eventsProcessed: 0,
        storageMode: "memory",
        message: "Sync cooldown active — retry in a few seconds.",
      },
      { status: 429 }
    );
  }

  lastSyncAt = now;

  try {
    const result = await syncIndexer();
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error("[api/sync]", error);
    return NextResponse.json(
      {
        synced: false,
        mode: "preview",
        chainId: null,
        fromBlock: null,
        toBlock: null,
        eventsProcessed: 0,
        storageMode: "memory",
        message: "Indexer sync failed — check /api/health and RPC status.",
      },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  return handleSync(req);
}

export async function POST(req: NextRequest) {
  return handleSync(req);
}
