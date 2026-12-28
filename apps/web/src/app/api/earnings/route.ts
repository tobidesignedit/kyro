import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getEarningsCalendar } from "@/lib/earnings";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  refresh: z.enum(["true", "false"]).optional(),
});

export async function GET(req: NextRequest) {
  try {
    const parsed = querySchema.safeParse({
      refresh: req.nextUrl.searchParams.get("refresh") || undefined,
    });

    const forceRefresh = parsed.success && parsed.data.refresh === "true";
    const result = await getEarningsCalendar({ forceRefresh });
    const configured = Boolean(
      process.env.FINNHUB_API_KEY?.trim() || process.env.FMP_API_KEY?.trim()
    );

    return NextResponse.json({
      items: result.items,
      total: result.items.length,
      source: result.source,
      status: result.status,
      configured,
      cached: result.cached,
      ...(result.retryAfterSec ? { retryAfterSec: result.retryAfterSec } : {}),
      updatedAt: Math.floor(Date.now() / 1000),
    });
  } catch (error) {
    console.error("[api/earnings]", error);
    return NextResponse.json(
      { error: "Failed to load earnings calendar" },
      { status: 500 }
    );
  }
}
