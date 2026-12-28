"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import type { PoolDTO } from "@kyro/shared";
import { ArrowRight, ExternalLink, ShieldCheck, Sparkles, TrendingUp, Wallet } from "lucide-react";
import { TierBadgeIcon } from "@/components/brand/TierBadgeIcon";
import { BetSlipDialog } from "@/components/pools/BetSlipDialog";
import { DashboardView } from "@/components/pools/DashboardView";
import { PoolCard } from "@/components/pools/PoolCard";
import { PoolCardSkeleton } from "@/components/ui/Skeleton";
import { RULES_REVIEWED_AT } from "@/lib/pools/format";
import { useKyroAuth } from "@/lib/web3/auth-context";

const STEPS = [
  {
    num: "01",
    title: "Pick an earnings pool",
    body: "Choose an upcoming tokenized stock report with a fixed consensus EPS and named source documented in our settlement rules.",
  },
  {
    num: "02",
    title: "Bet Beat or Miss",
    body: "Fund with USDC, USDT, ETH (auto-swapped), or $KYRO for boosted token-only pools. Review your parimutuel payout estimate before confirming.",
  },
  {
    num: "03",
    title: "Claim payout + $KYRO bonus",
    body: "After the 24-hour dispute window settles cleanly, claim winnings in one tap plus 5–12% $KYRO bonus back on winning profit.",
  },
];

export default function HomePage() {
  const { isConnected, openAuthModal } = useKyroAuth();
  const [selectedPool, setSelectedPool] = useState<{
    pool: PoolDTO;
    side: "beat" | "miss";
  } | null>(null);

  const previewQuery = useQuery({
    queryKey: ["pools-home-preview"],
    enabled: !isConnected,
    queryFn: async () => {
      const res = await fetch("/api/pools?status=Open", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load preview markets");
      return (await res.json()) as { pools: PoolDTO[]; updatedAt?: number };
    },
  });

  const openPools = previewQuery.data?.pools ?? [];

  const heroPool = useMemo(() => {
    if (openPools.length === 0) return null;
    // Prefer standard NVDA USDC pool for the crisp Beat/Miss hero preview
    return (
      openPools.find((p) => p.ticker === "NVDA" && p.poolType === "standard") ??
      openPools[0]
    );
  }, [openPools]);

  const featuredPools = useMemo(() => {
    if (openPools.length === 0) return [];
    const others = heroPool
      ? openPools.filter((p) => p.address !== heroPool.address)
      : openPools;
    return (others.length >= 3 ? others : openPools).slice(0, 3);
  }, [openPools, heroPool]);

  if (isConnected) {
    return <DashboardView />;
  }

  return (
    <div className="space-y-12 py-2 sm:py-4">
      {/* Hero: ~60/40 desktop split with live mini market card on the right */}
      <section className="kyro-card relative overflow-hidden p-5 sm:p-8 lg:p-10">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center lg:gap-10">
          {/* Left column (~60%) */}
          <div className="min-w-0 lg:col-span-7">
            <p className="kyro-fade-up mb-4 text-xs font-semibold uppercase tracking-[0.08em] text-[#A5B4C8]">
              Robinhood Chain · Parimutuel Earnings
            </p>

            <h1 className="kyro-fade-up kyro-delay-1 text-[30px] font-bold leading-[1.12] tracking-[-0.03em] text-[#F3F6F9] sm:text-[40px] lg:text-[44px]">
              Trade tokenized stock earnings on-chain with transparent rules.
            </h1>

            <p className="kyro-fade-up kyro-delay-2 mt-4 max-w-2xl text-[15px] leading-relaxed text-[#A5B4C8] sm:text-base">
              Predict whether major tickers Beat or Miss consensus EPS before the bell.{" "}
              <Link
                href="/docs#parimutuel"
                className="font-medium text-[#F3F6F9] underline decoration-white/30 underline-offset-2 hover:text-white"
              >
                Zero house edge
              </Link>
              ,{" "}
              <Link
                href="/docs#eps-sources"
                className="font-medium text-[#F3F6F9] underline decoration-white/30 underline-offset-2 hover:text-white"
              >
                24-hour dispute protection
              </Link>
              , and{" "}
              <Link
                href="/docs#bonuses"
                className="font-medium text-[#F3F6F9] underline decoration-white/30 underline-offset-2 hover:text-white"
              >
                5–12% $KYRO bonus back
              </Link>{" "}
              on winning profit.
            </p>

            {/* One primary CTA + Explore (duplicate Sign-in options link removed) */}
            <div className="kyro-fade-up kyro-delay-3 mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <button
                type="button"
                onClick={openAuthModal}
                className="kyro-btn-primary w-full px-6 sm:w-auto"
              >
                <Wallet className="h-4 w-4" aria-hidden="true" />
                <span>Sign in &amp; trade</span>
              </button>
              <Link
                href="/pools"
                className="kyro-btn-secondary w-full px-5 sm:w-auto"
              >
                <span>Explore markets</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            {/* 2x2 Hero Stats Grid (linked to docs/rules with timestamp) */}
            <div className="kyro-fade-up kyro-delay-4 mt-8 grid grid-cols-2 gap-3 border-t border-[rgba(255,255,255,0.08)] pt-6">
              <Link
                href="/docs#eps-sources"
                className="group rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#11161D] p-3.5 transition-colors hover:border-[rgba(255,255,255,0.2)]"
              >
                <span className="flex items-center justify-between gap-1 text-xs font-semibold uppercase tracking-[0.03em] text-[#8A9AB0]">
                  Settlement rule
                  <ExternalLink className="h-3 w-3 opacity-70 group-hover:opacity-100" aria-hidden="true" />
                </span>
                <span className="mt-1 block text-sm font-semibold text-[#F3F6F9]">
                  EPS &gt; consensus = Beat
                </span>
              </Link>

              <Link
                href="/docs#parimutuel"
                className="group rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#11161D] p-3.5 transition-colors hover:border-[rgba(255,255,255,0.2)]"
              >
                <span className="flex items-center justify-between gap-1 text-xs font-semibold uppercase tracking-[0.03em] text-[#8A9AB0]">
                  Zero house edge
                  <ExternalLink className="h-3 w-3 opacity-70 group-hover:opacity-100" aria-hidden="true" />
                </span>
                <span className="mt-1 block text-sm font-semibold text-[#F3F6F9]">
                  100% parimutuel
                </span>
              </Link>

              <Link
                href="/docs#bonuses"
                className="group rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#11161D] p-3.5 transition-colors hover:border-[rgba(255,255,255,0.2)]"
              >
                <span className="flex items-center justify-between gap-1 text-xs font-semibold uppercase tracking-[0.03em] text-[#8A9AB0]">
                  Bonus back
                  <ExternalLink className="h-3 w-3 opacity-70 group-hover:opacity-100" aria-hidden="true" />
                </span>
                <span className="mt-1 block font-mono text-sm font-semibold tabular-nums text-[#F3F6F9]">
                  5% – 12% $KYRO
                </span>
              </Link>

              <Link
                href="/docs#fees"
                className="group rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#11161D] p-3.5 transition-colors hover:border-[rgba(255,255,255,0.2)]"
              >
                <span className="flex items-center justify-between gap-1 text-xs font-semibold uppercase tracking-[0.03em] text-[#8A9AB0]">
                  Protocol fee cap
                  <ExternalLink className="h-3 w-3 opacity-70 group-hover:opacity-100" aria-hidden="true" />
                </span>
                <span className="mt-1 block font-mono text-sm font-semibold tabular-nums text-[#F3F6F9]">
                  2.50% (max 3.00%)
                </span>
              </Link>
            </div>

            <p className="kyro-fade-up kyro-delay-5 mt-3 text-xs text-[#8A9AB0]">
              Rules &amp; fee parameters verified{" "}
              <span className="font-mono text-[#A5B4C8]">{RULES_REVIEWED_AT}</span>{" "}
              ·{" "}
              <Link
                href="/docs"
                className="font-medium text-[#A5B4C8] underline decoration-white/25 underline-offset-2 hover:text-[#F3F6F9]"
              >
                Read protocol docs
              </Link>
              {" · "}
              <Link
                href="/trust#status"
                className="font-medium text-[#F4C46B] underline decoration-[#F4C46B]/40 underline-offset-2 hover:text-[#F9D99B]"
              >
                Preview · Unaudited
              </Link>
            </p>
          </div>

          {/* Right column (~40%): Live mini market card or honest pre-deployment state */}
          <div className="kyro-card-reveal kyro-delay-2 min-w-0 lg:col-span-5">
            {previewQuery.isLoading ? (
              <PoolCardSkeleton />
            ) : heroPool ? (
              <div className="rounded-[16px] border border-[rgba(255,255,255,0.12)] bg-[#0B0F14] p-1 transition-transform duration-300 ease-out hover:-translate-y-0.5">
                <PoolCard
                  pool={heroPool}
                  eyebrow="Live market"
                  onSelectBet={(p, side) => setSelectedPool({ pool: p, side })}
                />
              </div>
            ) : (
              <div className="kyro-card space-y-4 p-5 sm:p-6">
                <div className="space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#F4C46B]">
                    Awaiting on-chain deployment
                  </p>
                  <h2 className="text-lg font-bold tracking-[-0.02em] text-[#F3F6F9]">
                    Live markets not yet deployed
                  </h2>
                  <p className="text-sm leading-relaxed text-[#A5B4C8]">
                    Zero live pools are indexed on Robinhood Chain yet. Smart contracts and oracle feeds must be deployed before real-money trading opens.
                  </p>
                </div>

                <div className="space-y-2 rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#11161D] p-3.5">
                  <div className="flex items-center justify-between text-xs text-[#8A9AB0]">
                    <span>Beat / Miss parimutuel split</span>
                    <span className="font-mono">Illustrative</span>
                  </div>
                  <div className="kyro-bar-shimmer flex h-2.5 w-full overflow-hidden rounded-full bg-[#1B222C]">
                    <div className="kyro-bar-beat h-full bg-[#22B55B]" style={{ width: "58%" }} />
                    <div className="kyro-bar-miss h-full bg-[#DC2626]" style={{ width: "42%" }} />
                  </div>
                  <p className="text-xs text-[#8A9AB0]">
                    Real odds populate automatically from on-chain deposits once pools launch.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <Link href="/trust#contracts" className="kyro-btn-secondary flex-1">
                    Deployment status
                  </Link>
                  <Link href="/docs" className="kyro-btn-secondary flex-1">
                    Read rules
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 3-step explainer */}
      <section className="kyro-fade-up kyro-delay-3 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-bold tracking-[-0.02em] text-[#F3F6F9]">
            How kyro works
          </h2>
          <Link
            href="/docs"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] px-2 text-sm font-semibold text-[#A5B4C8] hover:text-[#F3F6F9]"
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Settlement rules &amp; proof
          </Link>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {STEPS.map((step, idx) => (
            <div
              key={step.num}
              className={`kyro-card kyro-fade-up kyro-delay-${Math.min(idx + 3, 5)} p-5 transition-transform duration-300 ease-out hover:-translate-y-0.5`}
            >
              <span className="font-mono text-xs font-semibold text-[#8A9AB0]">
                {step.num}
              </span>
              <h3 className="mt-2 text-base font-semibold text-[#F3F6F9]">
                {step.title}
              </h3>
              <p className="mt-1.5 text-[15px] leading-relaxed text-[#A5B4C8]">
                {step.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Open Markets */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold tracking-[-0.02em] text-[#F3F6F9]">
              Open earnings markets
            </h2>
            <p className="mt-0.5 text-[15px] text-[#A5B4C8]">
              {featuredPools.length > 0
                ? "Active on-chain pools closing soon."
                : "No live on-chain pools are currently open."}
            </p>
          </div>
          <Link href="/pools" className="kyro-btn-secondary">
            <TrendingUp className="h-4 w-4" aria-hidden="true" />
            <span>View all markets</span>
          </Link>
        </div>

        {previewQuery.isLoading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <PoolCardSkeleton key={i} />
            ))}
          </div>
        ) : featuredPools.length === 0 ? (
          <div className="kyro-card flex flex-wrap items-center justify-between gap-4 p-6">
            <div>
              <p className="text-base font-semibold text-[#F3F6F9]">
                No live pools deployed yet
              </p>
              <p className="mt-1 text-sm text-[#A5B4C8]">
                Simulated seed markets are disabled in production. Pools will appear here as soon as the Kyro factory is deployed on Robinhood Chain and indexed.
              </p>
            </div>
            <Link href="/trust#contracts" className="kyro-btn-secondary">
              View contract status
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {featuredPools.map((pool) => (
              <PoolCard
                key={pool.address}
                pool={pool}
                onSelectBet={(p, side) => setSelectedPool({ pool: p, side })}
              />
            ))}
          </div>
        )}
      </section>

      {/* 4 Soulbound Tiers teaser */}
      <section className="kyro-card flex flex-wrap items-center justify-between gap-6 p-6">
        <div className="max-w-xl">
          <h2 className="text-lg font-bold tracking-[-0.01em] text-[#F3F6F9]">
            Four soulbound tiers that never drop
          </h2>
          <p className="mt-1.5 text-[15px] leading-relaxed text-[#A5B4C8]">
            Earn permanent Scout, Runner, Operator, and Apex badges through cumulative USDC volume for higher $KYRO bonus back, lower fees, early pool access, and reduced creation bonds.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          {([1, 2, 3, 4] as const).map((tier) => (
            <TierBadgeIcon key={tier} tier={tier} size={48} showLabel={false} />
          ))}
          <Link href="/tiers" className="kyro-btn-secondary">
            Compare tiers
          </Link>
        </div>
      </section>

      <BetSlipDialog
        pool={selectedPool?.pool ?? null}
        initialSide={selectedPool?.side ?? "beat"}
        open={Boolean(selectedPool)}
        onClose={() => setSelectedPool(null)}
      />
    </div>
  );
}
