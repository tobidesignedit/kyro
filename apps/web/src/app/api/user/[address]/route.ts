import {
  DEFAULT_CHAIN_ID,
  getChainById,
  type UserDashboardDTO,
} from "@kyro/shared";
import { NextRequest, NextResponse } from "next/server";
import { createPublicClient, formatUnits, http, parseAbi, type Address } from "viem";
import { z } from "zod";
import {
  DEMO_BALANCES,
  DEMO_USER_ADDRESS,
  ensureIndexerSynced,
  getKyroStore,
  isSeedDataEnabled,
} from "@/lib/db";
import { resolveDeploymentAddresses } from "@/lib/web3/deployments";

export const dynamic = "force-dynamic";

const paramsSchema = z.object({
  address: z.string().regex(/^0x[0-9a-fA-F]{40}$/, "Invalid wallet address"),
});

const ERC20_BALANCE_ABI = parseAbi([
  "function balanceOf(address account) view returns (uint256)",
]);

const ZERO_ADDR = "0x0000000000000000000000000000000000000000";

async function fetchLiveBalances(address: Address): Promise<{
  eth: number;
  usdc: number;
  usdt: number;
  kyro: number;
  isDemo: boolean;
  contractsDeployed: boolean;
}> {
  const rawChainId = Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? DEFAULT_CHAIN_ID);
  const chainId = Number.isFinite(rawChainId) && rawChainId > 0 ? rawChainId : DEFAULT_CHAIN_ID;
  const chain = getChainById(chainId);
  const rpcUrl =
    process.env.NEXT_PUBLIC_RPC_URL?.trim() || chain?.rpcUrls.default.http[0] || "";
  const deployment = resolveDeploymentAddresses(chainId);
  const contractsDeployed = Boolean(deployment);

  if (!rpcUrl) {
    return { eth: 0, usdc: 0, usdt: 0, kyro: 0, isDemo: false, contractsDeployed };
  }

  const client = createPublicClient({
    chain,
    transport: http(rpcUrl, { timeout: 4_000 }),
  });

  let eth = 0;
  let usdc = 0;
  let usdt = 0;
  let kyro = 0;

  const readToken = async (token: string | undefined, decimals: number): Promise<number> => {
    if (!token || token.toLowerCase() === ZERO_ADDR) return 0;
    try {
      const bal = await client.readContract({
        address: token as Address,
        abi: ERC20_BALANCE_ABI,
        functionName: "balanceOf",
        args: [address],
      });
      return Number(formatUnits(bal, decimals));
    } catch {
      return 0;
    }
  };

  try {
    const [ethWei, usdcVal, usdtVal, kyroVal] = await Promise.all([
      client.getBalance({ address }).catch(() => 0n),
      readToken(deployment?.usdc, 6),
      readToken(deployment?.usdt, 6),
      readToken(deployment?.kyroToken, 18),
    ]);
    eth = Number(formatUnits(ethWei, 18));
    usdc = usdcVal;
    usdt = usdtVal;
    kyro = kyroVal;
  } catch {
    // Return real zeroes if RPC call fails — never fabricate demo balances
  }

  return { eth, usdc, usdt, kyro, isDemo: false, contractsDeployed };
}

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
    await ensureIndexerSynced();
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
      balancesResult,
    ] = await Promise.all([
      store.getTierProfile(address),
      store.getTierHistory(address),
      store.getUserBets(address),
      store.getUserClaims(address),
      store.getUserBonuses(address),
      store.getUserConvictionLocks(address),
      store.getUserActivity(address, 30),
      isSeedDataEnabled() && address === DEMO_USER_ADDRESS
        ? Promise.resolve({ ...DEMO_BALANCES, contractsDeployed: false })
        : fetchLiveBalances(address as Address),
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

    const { contractsDeployed, ...balances } = balancesResult;

    const payload: UserDashboardDTO = {
      address,
      mode: contractsDeployed ? "live" : "preview",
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
