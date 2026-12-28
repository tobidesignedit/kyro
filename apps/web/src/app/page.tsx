"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import type { PoolDTO } from "@kyro/shared";
import { ArrowRight, ShieldCheck, Sparkles, TrendingUp, Wallet } from "lucide-react";
import { TierBadgeIcon } from "@/components/brand/TierBadgeIcon";
import { BetSlipDialog } from "@/components/pools/BetSlipDialog";
import { DashboardView } from "@/components/pools/DashboardView";
import { PoolCard } from "@/components/pools/PoolCard";
import { PoolCardSkeleton } from "@/components/ui/Skeleton";
import { useKyroAuth } from "@/lib/web3/auth-context";

const STEPS = [
  {
    num: "01",
    title: "Pick an earnings pool",
    body: "Choose an upcoming tokenized stock report with a fixed consensus EPS and named SEC/Finnhub data source.",
  },
  {
    num: "02",
    title: "Bet Beat or Miss",
    body: "Fund with USDC, USDT, ETH (auto-swapped), or $KYRO for boosted token-only pools. See your exact parimutuel estimate before confirming.",
  },
  {
    num: "03",
    title: "Claim payout + $KYRO bonus",
    body: "After the 24-hour dispute window settles cleanly, claim your winnings in one tap plus 5–12% $KYRO bonus back on profit.",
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
      return (await res.json()) as { pools: PoolDTO[] };
    },
  });

  if (isConnected) {
    return <DashboardView />;
  }

  const featuredPools = (previewQuery.data?.pools ?? []).slice(0, 3);

  return (
    <div className="space-y-12 py-4">
      {/* Hero */}
      <section className="kyro-card relative overflow-hidden p-6 sm:p-10">
        <div className="max-w-3xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[rgba(0,200,5,0.32)] bg-[rgba(0,200,5,0.12)] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.05em] text-[#00C805]">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Robinhood Chain · Parimutuel Earnings</span>
          </div>

          <h1 className="text-[32px] font-bold leading-[1.12] tracking-[-0.03em] text-[#F3F6F9] sm:text-[42px]">
            Trade tokenized stock earnings on-chain with transparent rules.
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#94A3B8]">
            Predict whether major tickers Beat or Miss consensus EPS before the bell. Zero house edge, 24-hour dispute protection, and up to 12% $KYRO bonus back on every winning profit.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={openAuthModal}
              className="kyro-btn-primary px-6"
            >
              <Wallet className="h-4 w-4" aria-hidden="true" />
              <span>Sign in &amp; trade</span>
            </button>
            <Link href="/pools" className="kyro-btn-secondary px-5">
              <span>Explore open markets</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/signin"
              className="px-2 text-sm font-semibold text-[#94A3B8] hover:text-[#F3F6F9]"
            >
              Sign-in options
            </Link>
          </div>
        </div>

        <div className="mt-8 grid grid-cols-2 gap-3 border-t border-[rgba(255,255,255,0.08)] pt-6 sm:grid-cols-4">
          <div>
            <span className="block text-[11px] font-semibold uppercase tracking-[0.04em] text-[#7A899E]">
              Settlement rule
            </span>
            <span className="mt-1 block text-sm font-semibold text-[#F3F6F9]">
              EPS &gt; consensus = Beat
            </span>
          </div>
          <div>
            <span className="block text-[11px] font-semibold uppercase tracking-[0.04em] text-[#7A899E]">
              Dispute window
            </span>
            <span className="mt-1 block font-mono text-sm font-medium tabular-nums text-[#F3F6F9]">
              24h · $250 bond
            </span>
          </div>
          <div>
            <span className="block text-[11px] font-semibold uppercase tracking-[0.04em] text-[#7A899E]">
              Bonus back
            </span>
            <span className="mt-1 block font-mono text-sm font-medium tabular-nums text-[#00C805]">
              5% – 12% $KYRO
            </span>
          </div>
          <div>
            <span className="block text-[11px] font-semibold uppercase tracking-[0.04em] text-[#7A899E]">
              Protocol fee cap
            </span>
            <span className="mt-1 block font-mono text-sm font-medium tabular-nums text-[#F3F6F9]">
              Max 3.00%
            </span>
          </div>
        </div>
      </section>

      {/* 3-step explainer */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xl font-bold tracking-[-0.02em] text-[#F3F6F9]">
            How kyro works
          </h2>
          <Link
            href="/tiers"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00C805] hover:underline"
          >
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Tier rewards
          </Link>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {STEPS.map((step) => (
            <div key={step.num} className="kyro-card p-5">
              <span className="font-mono text-xs font-semibold text-[#00C805]">
                {step.num}
              </span>
              <h3 className="mt-2 text-base font-semibold text-[#F3F6F9]">
                {step.title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#94A3B8]">
                {step.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Live Preview Strip of Open Markets */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold tracking-[-0.02em] text-[#F3F6F9]">
              Open earnings markets
            </h2>
            <p className="mt-0.5 text-sm text-[#94A3B8]">
              Live preview of active pools closing soon.
            </p>
          </div>
          <Link href="/pools" className="kyro-btn-secondary">
            <TrendingUp className="h-4 w-4" aria-hidden="true" />
            <span>View all markets</span>
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {previewQuery.isLoading
            ? [1, 2, 3].map((i) => <PoolCardSkeleton key={i} />)
            : featuredPools.map((pool) => (
                <PoolCard
                  key={pool.address}
                  pool={pool}
                  onSelectBet={(p, side) => setSelectedPool({ pool: p, side })}
                />
              ))}
        </div>
      </section>

      {/* 4 Soulbound Tiers teaser */}
      <section className="kyro-card flex flex-wrap items-center justify-between gap-6 p-6">
        <div className="max-w-xl">
          <h2 className="text-lg font-bold tracking-[-0.01em] text-[#F3F6F9]">
            Four soulbound tiers that never drop
          </h2>
          <p className="mt-1 text-sm text-[#94A3B8]">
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
