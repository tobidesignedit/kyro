import {
  DISPUTE_BOND_USDC,
  TIERS,
  calculateEffectiveFeeBps,
  estimatePayoutPerUnit,
  type TierId,
} from "@kyro/shared";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ensureIndexerSynced, getKyroStore } from "@/lib/db";

export const dynamic = "force-dynamic";

const paramsSchema = z.object({
  address: z.string().regex(/^0x[0-9a-fA-F]{40}$/, "Invalid pool address"),
});

const querySchema = z.object({
  tier: z.coerce.number().int().min(1).max(4).optional(),
});

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ address: string }> }
) {
  try {
    const rawParams = await context.params;
    const parsedParams = paramsSchema.safeParse(rawParams);
    if (!parsedParams.success) {
      return NextResponse.json(
        { error: "Invalid pool address", details: parsedParams.error.flatten() },
        { status: 400 }
      );
    }

    const parsedQuery = querySchema.safeParse({
      tier: req.nextUrl.searchParams.get("tier") || undefined,
    });
    const activeTier = (parsedQuery.success ? parsedQuery.data.tier ?? 1 : 1) as TierId;

    await ensureIndexerSynced();
    const store = await getKyroStore();
    const pool = await store.getPoolByAddress(parsedParams.data.address, activeTier);
    if (!pool) {
      return NextResponse.json({ error: "Pool not found" }, { status: 404 });
    }

    const recentBets = await store.getBetsByPool(pool.address, 25);
    const boostForQuote = pool.poolType === "token" ? pool.boostedPrizePool : 0;

    const quotesByTier = TIERS.map((tier) => ({
      tierId: tier.id,
      tierName: tier.name,
      effectiveFeeBps: calculateEffectiveFeeBps(pool.protocolFeeBps, tier.feeDiscountBps),
      beatPayoutPerUnit: estimatePayoutPerUnit(
        true,
        pool.beatTotal,
        pool.missTotal,
        pool.protocolFeeBps,
        tier.feeDiscountBps,
        boostForQuote
      ),
      missPayoutPerUnit: estimatePayoutPerUnit(
        false,
        pool.beatTotal,
        pool.missTotal,
        pool.protocolFeeBps,
        tier.feeDiscountBps,
        boostForQuote
      ),
      maxBetUsdc: tier.maxBetUsdc,
    }));

    const nowSec = Math.floor(Date.now() / 1000);
    const disputeStatus = {
      isResolving: pool.state === "Resolving",
      disputed: pool.disputed,
      disputeBondUsdc: DISPUTE_BOND_USDC,
      disputeDeadline: pool.disputeDeadline,
      secondsRemaining: pool.disputeDeadline
        ? Math.max(0, pool.disputeDeadline - nowSec)
        : 0,
      canDispute:
        pool.state === "Resolving" &&
        !pool.disputed &&
        pool.disputeDeadline !== null &&
        nowSec < pool.disputeDeadline,
      canFinalize:
        pool.state === "Resolving" &&
        !pool.disputed &&
        pool.disputeDeadline !== null &&
        nowSec >= pool.disputeDeadline,
      challenger: pool.disputeChallenger,
      reason: pool.disputeReason,
      evidenceUri: pool.evidenceUri,
    };

    return NextResponse.json({
      pool,
      recentBets,
      disputeStatus,
      quotesByTier,
      storageMode: store.getStorageMode(),
    });
  } catch (error) {
    console.error("[api/pools/[address]]", error);
    return NextResponse.json(
      { error: "Failed to load pool detail" },
      { status: 500 }
    );
  }
}
