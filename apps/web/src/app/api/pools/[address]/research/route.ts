import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ensureIndexerSynced, getKyroStore } from "@/lib/db";
import { getPoolResearch } from "@/lib/research";

export const dynamic = "force-dynamic";

const paramsSchema = z.object({
  address: z.string().regex(/^0x[0-9a-fA-F]{40}$/, "Invalid pool address"),
});
const tickerSchema = z.string().regex(/^[A-Z][A-Z0-9.-]{0,9}$/);

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ address: string }> }
) {
  const params = paramsSchema.safeParse(await context.params);
  if (!params.success) {
    return NextResponse.json({ error: "Invalid pool address" }, { status: 400 });
  }

  try {
    await ensureIndexerSynced();
    const store = await getKyroStore();
    const pool = await store.getPoolByAddress(params.data.address);
    if (!pool) return NextResponse.json({ error: "Pool not found" }, { status: 404 });

    const ticker = tickerSchema.safeParse(pool.ticker.toUpperCase());
    if (!ticker.success) {
      return NextResponse.json({ error: "Pool ticker is not supported" }, { status: 422 });
    }

    const result = await getPoolResearch({
      ticker: ticker.data,
      company: pool.company,
      reportDate: new Date(pool.reportTime * 1000).toISOString().slice(0, 10),
      consensusEps: pool.consensusEps,
      actualEps: pool.actualEps,
      dataSource: pool.dataSource,
    });
    return NextResponse.json(result, {
      headers: {
        "Cache-Control": "private, max-age=60, stale-while-revalidate=300",
      },
    });
  } catch (error) {
    console.error("[api/pools/[address]/research]", error);
    return NextResponse.json(
      { error: "Research data is temporarily unavailable" },
      { status: 503, headers: { "Retry-After": "60" } }
    );
  }
}
