"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  TIERS,
  formatCountdown,
  formatKyro,
  formatUsdc,
  type PoolDTO,
  type TierId,
} from "@kyro/shared";
import {
  ArrowRight,
  Clock,
  RefreshCw,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Trophy,
  Wallet,
} from "lucide-react";
import { TierBadgeIcon, type TierLevel } from "@/components/brand/TierBadgeIcon";
import { BetSlipDialog } from "@/components/pools/BetSlipDialog";
import { StatCard } from "@/components/ui/StatCard";
import { OutcomeBadge, PoolStatePill } from "@/components/ui/StatusPill";
import { getPoolDisplayTitle } from "@/lib/pools/format";
import { useKyroAuth } from "@/lib/web3/auth-context";
import { useNowSec } from "@/lib/web3/use-now";

export function DashboardView() {
  const {
    address,
    isConnected,
    mode,
    tierProfile,
    userDashboard,
    demoBalancesOverride,
    loadingUser,
    openAuthModal,
    refreshUser,
  } = useKyroAuth();
  const nowSec = useNowSec(1000);
  const [selectedPool, setSelectedPool] = useState<{
    pool: PoolDTO;
    side: "beat" | "miss";
  } | null>(null);

  const poolsQuery = useQuery({
    queryKey: ["pools-open-dashboard", tierProfile?.effectiveTier ?? 1],
    queryFn: async () => {
      const tier = tierProfile?.effectiveTier ?? 1;
      const res = await fetch(`/api/pools?status=Open&tier=${tier}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("Failed to load open pools");
      return (await res.json()) as { pools: PoolDTO[] };
    },
  });

  const nextToClose = useMemo(() => {
    const list = poolsQuery.data?.pools ?? [];
    return [...list].sort((a, b) => a.lockTime - b.lockTime).slice(0, 4);
  }, [poolsQuery.data?.pools]);

  if (!isConnected || !address) {
    return (
      <div className="kyro-card mx-auto max-w-2xl p-8 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-[rgba(34,181,91,0.40)] bg-[rgba(34,181,91,0.14)] text-[#5CE08B]">
          <Wallet className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-bold tracking-[-0.02em] text-[#F3F6F9]">
          Sign in to view your dashboard
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-[#A5B4C8]">
          Connect a wallet or continue with Google or email to track your earnings positions, tier progress, and $KYRO bonuses.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={openAuthModal}
            className="kyro-btn-primary"
          >
            Sign in
          </button>
          <Link href="/pools" className="kyro-btn-secondary">
            Browse open markets
          </Link>
        </div>
      </div>
    );
  }

  const balances = demoBalancesOverride ?? userDashboard?.balances ?? {
    eth: 0,
    usdc: 0,
    usdt: 0,
    kyro: 0,
  };
  const stats = userDashboard?.stats;
  const effectiveTier = (tierProfile?.effectiveTier ?? 1) as TierLevel;
  const nextTierId = (tierProfile?.nextTier ?? null) as TierId | null;
  const nextTierDef = nextTierId ? TIERS.find((t) => t.id === nextTierId) : null;
  const recentUpgrade = userDashboard?.tierHistory?.[0] ?? null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-bold leading-tight tracking-[-0.02em] text-[#F3F6F9]">
            Dashboard
          </h1>
          <p className="mt-1 text-sm text-[#A5B4C8]">
            Overview of your positions, upcoming locks, and tier rewards.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              void refreshUser();
              void poolsQuery.refetch();
            }}
            className="kyro-btn-secondary"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Refresh</span>
          </button>
          <Link href="/pools" className="kyro-btn-primary">
            <span>Explore Markets</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {/* Upgrade notice banner */}
      {recentUpgrade ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-5 py-3.5">
          <div className="flex items-center gap-3">
            <TierBadgeIcon
              tier={recentUpgrade.newTier as TierLevel}
              size={24}
              isTeamGranted={recentUpgrade.eventType === "TierGranted"}
            />
            <div className="text-sm">
              <span className="font-semibold text-[#F3F6F9]">
                {recentUpgrade.eventType === "TierGranted"
                  ? "Team-granted tier active"
                  : `Tier upgraded to ${TIERS.find((t) => t.id === recentUpgrade.newTier)?.name ?? ""}`}
              </span>
              {recentUpgrade.reason ? (
                <span className="ml-2 text-[#A5B4C8]">
                  · {recentUpgrade.reason}
                </span>
              ) : null}
            </div>
          </div>
          <Link
            href="/tiers"
            className="text-xs font-semibold text-[#5CE08B] hover:underline"
          >
            Compare tiers
          </Link>
        </div>
      ) : null}

      {/* Primary KPI row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="USDC Balance"
          value={formatUsdc(balances.usdc)}
          hint={`${formatUsdc(balances.usdt)} USDT · ${balances.eth.toFixed(3)} ETH`}
          icon={<Wallet className="h-4 w-4" aria-hidden="true" />}
        />
        <StatCard
          label="Active Bets"
          value={formatUsdc(stats?.activeStakeUsdc ?? 0)}
          hint={`${userDashboard?.activeBets.length ?? 0} open positions`}
          icon={<TrendingUp className="h-4 w-4" aria-hidden="true" />}
        />
        <StatCard
          label="30-Day Wins"
          value={String(stats?.winsLast30d ?? 0)}
          accent="emerald"
          hint={
            stats
              ? `${stats.netProfit30dUsdc >= 0 ? "+" : ""}${formatUsdc(stats.netProfit30dUsdc)} net`
              : "No settled pools yet"
          }
          icon={<Trophy className="h-4 w-4" aria-hidden="true" />}
        />
        <StatCard
          label="$KYRO Balance"
          value={formatKyro(balances.kyro, { decimals: 0, symbol: false })}
          accent="emerald"
          hint={`${((tierProfile?.bonusBackBps ?? 500) / 100).toFixed(0)}% bonus back · ${formatKyro(stats?.claimableKyro ?? 0, { decimals: 0 })} claimable`}
          icon={<Sparkles className="h-4 w-4" aria-hidden="true" />}
        />
      </div>

      {/* Tier Card + Claimable Alert */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="kyro-card-accent p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <TierBadgeIcon
                tier={effectiveTier}
                size={48}
                isTeamGranted={Boolean(tierProfile?.isGranted)}
              />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-bold tracking-[-0.02em] text-[#F3F6F9]">
                    {tierProfile?.tierName ?? "Scout"} Tier
                  </h2>
                  {tierProfile?.isGranted ? (
                    <span className="rounded-full border border-[rgba(34,181,91,0.40)] bg-[rgba(34,181,91,0.14)] px-2 py-0.5 text-xs font-semibold uppercase tracking-[0.05em] text-[#5CE08B]">
                      Team
                    </span>
                  ) : null}
                </div>
                <p className="mt-0.5 text-[13px] text-[#A5B4C8]">
                  <span className="font-mono tabular-nums text-[#F3F6F9]">
                    {((tierProfile?.bonusBackBps ?? 500) / 100).toFixed(0)}%
                  </span>{" "}
                  bonus back ·{" "}
                  <span className="font-mono tabular-nums text-[#F3F6F9]">
                    {((tierProfile?.feeDiscountBps ?? 0) / 100).toFixed(0)}%
                  </span>{" "}
                  fee discount · Max bet{" "}
                  <span className="font-mono tabular-nums text-[#F3F6F9]">
                    {formatUsdc(tierProfile?.maxBetUsdc ?? 500, { decimals: 0 })}
                  </span>
                </p>
              </div>
            </div>

            {nextTierDef ? (
              <div className="flex items-center gap-2 rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] px-3 py-2">
                <TierBadgeIcon tier={nextTierDef.id as TierLevel} size={24} locked />
                <div className="text-xs">
                  <span className="block text-[#8A9AB0]">Next tier</span>
                  <span className="font-semibold text-[#F3F6F9]">{nextTierDef.name}</span>
                </div>
              </div>
            ) : (
              <span className="kyro-chip border-[rgba(34,181,91,0.40)] text-[#5CE08B]">
                Highest tier unlocked
              </span>
            )}
          </div>

          <div className="mt-5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#A5B4C8]">
                {nextTierDef
                  ? `${Math.round(tierProfile?.lifetimeWageredUsdc ?? 0).toLocaleString()} / ${nextTierDef.thresholdUsdc.toLocaleString()} USDC wagered`
                  : `${Math.round(tierProfile?.lifetimeWageredUsdc ?? 0).toLocaleString()} USDC lifetime wagered`}
              </span>
              <span className="font-mono font-medium tabular-nums text-[#5CE08B]">
                {Math.round(tierProfile?.progressToNextPct ?? 0)}%
              </span>
            </div>
            <div
              role="progressbar"
              aria-valuenow={Math.round(tierProfile?.progressToNextPct ?? 0)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Tier wager progress"
              className="h-2.5 w-full overflow-hidden rounded-full bg-[#151B22]"
            >
              <div
                className="h-full rounded-full bg-[#22B55B] transition-[width] duration-150"
                style={{
                  width: `${Math.max(4, Math.min(100, tierProfile?.progressToNextPct ?? 0))}%`,
                }}
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-3 text-xs">
            <Link
              href="/tiers"
              className="font-semibold text-[#5CE08B] hover:underline"
            >
              View tier ladder
            </Link>
            <span className="text-[#8595AA]">·</span>
            <Link
              href="/rewards"
              className="font-semibold text-[#A5B4C8] hover:text-[#F3F6F9]"
            >
              Claim $KYRO bonuses
            </Link>
            <span className="text-[#8595AA]">·</span>
            <Link
              href="/profile"
              className="font-semibold text-[#A5B4C8] hover:text-[#F3F6F9]"
            >
              Inspect soulbound badge
            </Link>
          </div>
        </div>

        {/* Ready to Claim summary */}
        <div className="kyro-card flex flex-col justify-between p-5">
          <div>
            <span className="text-xs font-semibold uppercase tracking-[0.04em] text-[#A5B4C8]">
              Claimable payouts
            </span>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#5CE08B]">
              {formatUsdc(stats?.claimableUsdc ?? 0)}
            </p>
            <p className="mt-1 font-mono text-sm tabular-nums text-[#F3F6F9]">
              + {formatKyro(stats?.claimableKyro ?? 0)}
            </p>
            <p className="mt-2 text-[13px] text-[#8A9AB0]">
              {userDashboard?.claimablePayouts.length ?? 0} settled pool(s) ready to claim in one batch transaction.
            </p>
          </div>
          <div className="mt-4 flex gap-2">
            <Link href="/closed" className="kyro-btn-primary flex-1">
              Go to Closed
            </Link>
            <Link href="/rewards" className="kyro-btn-secondary">
              Rewards
            </Link>
          </div>
        </div>
      </section>

      {/* Next Pools to Close */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold tracking-[-0.01em] text-[#F3F6F9]">
            Next pools to close
          </h2>
          <Link
            href="/pools"
            className="inline-flex min-h-[44px] items-center text-xs font-semibold text-[#F3F6F9] underline decoration-white/30 underline-offset-2 hover:text-white"
          >
            All markets
          </Link>
        </div>

        {poolsQuery.isLoading ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="kyro-card h-28 bg-[#151B22]" />
            ))}
          </div>
        ) : nextToClose.length === 0 ? (
          <div className="kyro-card p-6 text-sm text-[#A5B4C8]">
            No open pools right now. Check back ahead of upcoming earnings reports.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {nextToClose.map((pool) => (
              <div
                key={pool.address}
                className="kyro-card flex flex-col justify-between p-4 hover:border-[rgba(255,255,255,0.14)]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={`/pools/${pool.address}`}
                      className="text-sm font-bold leading-snug text-[#F3F6F9] hover:text-[#7DD3FC]"
                    >
                      {getPoolDisplayTitle(pool)}
                    </Link>
                    <span className="shrink-0 font-mono text-xs font-medium tabular-nums text-[#8A9AB0]">
                      EPS {pool.consensusEps}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-1.5 font-mono text-xs tabular-nums text-[#7DD3FC]">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {nowSec === null ? "—" : formatCountdown(pool.lockTime, nowSec)}
                    </span>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedPool({ pool, side: "beat" })}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-[8px] border border-[rgba(34,181,91,0.40)] bg-[rgba(34,181,91,0.14)] text-xs font-semibold text-[#5CE08B] hover:bg-[rgba(34,181,91,0.24)]"
                  >
                    <TrendingUp className="h-3 w-3" aria-hidden="true" />
                    BEAT
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedPool({ pool, side: "miss" })}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-[8px] border border-[rgba(224,82,133,0.40)] bg-[rgba(224,82,133,0.14)] text-xs font-semibold text-[#F48FB1] hover:bg-[rgba(224,82,133,0.24)]"
                  >
                    <TrendingDown className="h-3 w-3" aria-hidden="true" />
                    MISS
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Active Bets List */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold tracking-[-0.01em] text-[#F3F6F9]">
            Active positions
          </h2>
          <span className="kyro-chip">
            {mode === "live" ? "On-chain synced" : "Preview data"}
          </span>
        </div>

        {loadingUser && !userDashboard ? (
          <div className="kyro-card h-36 bg-[#151B22]" />
        ) : (userDashboard?.activeBets.length ?? 0) === 0 ? (
          <div className="kyro-card flex flex-wrap items-center justify-between gap-4 p-6">
            <div>
              <p className="text-sm font-semibold text-[#F3F6F9]">
                No active positions yet
              </p>
              <p className="mt-1 text-[13px] text-[#A5B4C8]">
                Pick an upcoming earnings pool to predict Beat or Miss.
              </p>
            </div>
            <Link href="/pools" className="kyro-btn-primary">
              Browse Open Pools
            </Link>
          </div>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-label="Active bets table"
            className="table-wrapper"
          >
            <table
              style={
                {
                  "--label-2": '"Side"',
                  "--label-3": '"Stake"',
                  "--label-4": '"Est. Payout"',
                  "--label-5": '"Status"',
                  "--label-6": '"Action"',
                } as React.CSSProperties
              }
            >
              <thead>
                <tr>
                  <th>Market</th>
                  <th>Side</th>
                  <th>Stake</th>
                  <th>Est. Payout</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {userDashboard?.activeBets.map((bet) => (
                  <tr key={bet.id}>
                    <th>
                      <Link
                        href={`/pools/${bet.poolAddress}`}
                        className="text-[#F3F6F9] hover:text-[#5CE08B]"
                      >
                        {bet.ticker}
                      </Link>
                      <span className="ml-2 text-xs font-normal text-[#8A9AB0]">
                        {bet.company}
                      </span>
                    </th>
                    <td>
                      <OutcomeBadge outcome={bet.isBeat ? "Beat" : "Miss"} />
                    </td>
                    <td className="font-mono tabular-nums">
                      {bet.amount.toLocaleString()} {bet.settlementSymbol}
                    </td>
                    <td className="font-mono tabular-nums text-[#5CE08B]">
                      {bet.estimatedPayout.toFixed(2)} {bet.settlementSymbol}
                    </td>
                    <td>
                      <PoolStatePill state={bet.poolState} />
                    </td>
                    <td>
                      <Link
                        href={`/pools/${bet.poolAddress}`}
                        className="text-xs font-semibold text-[#5CE08B] hover:underline"
                      >
                        View pool
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <BetSlipDialog
        pool={selectedPool?.pool ?? null}
        initialSide={selectedPool?.side ?? "beat"}
        open={Boolean(selectedPool)}
        onClose={() => setSelectedPool(null)}
        onSuccess={() => {
          void poolsQuery.refetch();
          void refreshUser();
        }}
      />
    </div>
  );
}
