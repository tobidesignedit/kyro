import type { UserDashboardDTO } from "@kyro/shared";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { DEMO_BALANCES, DEMO_USER_ADDRESS, getKyroStore } from "@/lib/db";

export const dynamic = "force-dynamic";

const paramsSchema = z.object({
  address: z.string().regex(/^0x[0-9a-fA-F]{40}$/, "Invalid wallet address"),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ address: string }> }
) {
  try {
    const rawParams = await context.params;
    const parsed = paramsSchema.safeParse(rawParams);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid wallet address", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const address = parsed.data.address.toLowerCase();
    const store = await getKyroStore();
    const nowSec = Math.floor(Date.now() / 1000);
    const thirtyDaysAgo = nowSec - 30 * 86_400;

    const [
      tierProfile,
      tierHistory,
      allBets,
      claims,
      bonuses,
      convictionLocks,
      activity,
    ] = await Promise.all([
      store.getTierProfile(address),
      store.getTierHistory(address),
      store.getUserBets(address),
      store.getUserClaims(address),
      store.getUserBonuses(address),
      store.getUserConvictionLocks(address),
      store.getUserActivity(address, 30),
    ]);

    const activeBets = allBets.filter(
      (b) => b.poolState === "Open" || b.poolState === "Locked" || b.poolState === "Resolving"
    );
    const settledBets = allBets.filter(
      (b) => b.poolState === "Settled" || b.poolState === "Cancelled"
    );
    const claimablePayouts = allBets.filter((b) => b.claimable);

    const activeStakeUsdc = activeBets.reduce((sum, b) => sum + b.amountUsdEq, 0);

    const winsLast30d = settledBets.filter(
      (b) =>
        b.poolState === "Settled" &&
        b.timestamp >= thirtyDaysAgo &&
        ((b.isBeat && b.finalOutcome === "Beat") ||
          (!b.isBeat && b.finalOutcome === "Miss"))
    ).length;

    const netProfit30dUsdc = settledBets
      .filter((b) => b.poolState === "Settled" && b.timestamp >= thirtyDaysAgo)
      .reduce((sum, b) => {
        if (b.settlementSymbol !== "USDC") return sum;
        const won =
          (b.isBeat && b.finalOutcome === "Beat") ||
          (!b.isBeat && b.finalOutcome === "Miss");
        return sum + (won ? b.estimatedPayout - b.amount : -b.amount);
      }, 0);

    const claimableUsdc = claimablePayouts
      .filter((b) => b.settlementSymbol === "USDC")
      .reduce((sum, b) => sum + b.estimatedPayout, 0);

    const claimableKyroFromPools = claimablePayouts
      .filter((b) => b.settlementSymbol === "KYRO")
      .reduce((sum, b) => sum + b.estimatedPayout, 0);

    const claimableBonusKyro = bonuses
      .filter(
        (b) =>
          b.status === "pending" ||
          (b.status === "locked" && b.unlockTime !== null && b.unlockTime <= nowSec)
      )
      .reduce(
        (sum, b) =>
          sum + (b.status === "pending" ? b.instantBonusKyro : b.lockedBonusKyro),
        0
      );

    const totalBonusesEarnedKyro = bonuses.reduce(
      (sum, b) =>
        sum +
        (b.status === "locked" || b.status === "lock_claimed"
          ? b.lockedBonusKyro
          : b.instantBonusKyro),
      0
    );

    const balances =
      address === DEMO_USER_ADDRESS
        ? DEMO_BALANCES
        : {
            eth: 0.5,
            usdc: 2500,
            usdt: 1000,
            kyro: 10000,
            isDemo: true,
          };

    const payload: UserDashboardDTO = {
      address,
      mode: process.env.NEXT_PUBLIC_RPC_URL ? "live" : "preview",
      balances,
      tierProfile,
      tierHistory,
      stats: {
        activeStakeUsdc: Math.round(activeStakeUsdc * 100) / 100,
        winsLast30d,
        netProfit30dUsdc: Math.round(netProfit30dUsdc * 100) / 100,
        claimableUsdc: Math.round(claimableUsdc * 100) / 100,
        claimableKyro: Math.round((claimableKyroFromPools + claimableBonusKyro) * 100) / 100,
        totalBonusesEarnedKyro: Math.round(totalBonusesEarnedKyro * 100) / 100,
        lifetimeWageredUsdc: tierProfile.lifetimeWageredUsdc,
      },
      activeBets,
      settledBets,
      claimablePayouts,
      bonuses,
      convictionLocks,
      claims,
      activity,
    };

    return NextResponse.json(payload);
  } catch (error) {
    console.error("[api/user/[address]]", error);
    return NextResponse.json(
      { error: "Failed to load user dashboard" },
      { status: 500 }
    );
  }
}
