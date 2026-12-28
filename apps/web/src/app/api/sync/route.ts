import { NextResponse } from "next/server";
import { syncIndexer } from "@/lib/db";

export const dynamic = "force-dynamic";

async function handleSync() {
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
        message: "Sync failed gracefully — continuing in preview mode.",
      },
      { status: 200 }
    );
  }
}

export async function GET() {
  return handleSync();
}

export async function POST() {
  return handleSync();
}
