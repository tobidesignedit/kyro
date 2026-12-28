import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ensureIndexerSynced, getKyroStore } from "@/lib/db";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export async function GET(req: NextRequest) {
  try {
    const parsed = querySchema.safeParse({
      limit: req.nextUrl.searchParams.get("limit") || undefined,
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid limit parameter", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    await ensureIndexerSynced();
    const store = await getKyroStore();
    const rows = await store.getLeaderboard(parsed.data.limit ?? 50);

    return NextResponse.json({
      rows,
      total: rows.length,
      storageMode: store.getStorageMode(),
      updatedAt: Math.floor(Date.now() / 1000),
    });
  } catch (error) {
    console.error("[api/leaderboard]", error);
    return NextResponse.json(
      { error: "Failed to load leaderboard" },
      { status: 500 }
    );
  }
}
