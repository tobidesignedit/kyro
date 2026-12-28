import { POOL_STATES, type TierId } from "@kyro/shared";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ensureIndexerSynced, getKyroStore } from "@/lib/db";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  status: z.enum(POOL_STATES).optional(),
  sector: z.string().trim().min(1).max(60).optional(),
  type: z.enum(["standard", "token"]).optional(),
  thisWeek: z.enum(["true", "false"]).optional(),
  earlyAccess: z.enum(["true", "false"]).optional(),
  search: z.string().trim().max(64).optional(),
  tier: z.coerce.number().int().min(1).max(4).optional(),
});

export async function GET(req: NextRequest) {
  try {
    const params = req.nextUrl.searchParams;
    const parsed = querySchema.safeParse({
      status: params.get("status") || undefined,
      sector: params.get("sector") || undefined,
      type: params.get("type") || undefined,
      thisWeek: params.get("thisWeek") || undefined,
      earlyAccess: params.get("earlyAccess") || undefined,
      search: params.get("search") || undefined,
      tier: params.get("tier") || undefined,
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid pool query parameters", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    await ensureIndexerSynced();
    const store = await getKyroStore();
    const q = parsed.data;
    const pools = await store.listPools({
      status: q.status,
      sector: q.sector,
      type: q.type,
      thisWeek: q.thisWeek === "true",
      earlyAccess: q.earlyAccess === "true",
      search: q.search,
      tierId: (q.tier ?? 1) as TierId,
    });

    return NextResponse.json({
      pools,
      total: pools.length,
      storageMode: store.getStorageMode(),
      updatedAt: Math.floor(Date.now() / 1000),
    });
  } catch (error) {
    console.error("[api/pools]", error);
    return NextResponse.json(
      { error: "Failed to load pools" },
      { status: 500 }
    );
  }
}
