"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import type { PoolDTO } from "@kyro/shared";
import { ArrowRight, Wallet } from "lucide-react";
import { TickerLogo } from "@/components/brand/TickerLogo";
import { HeroMarketMotion } from "@/components/charts/HeroMarketMotion";
import { BetSlipDialog } from "@/components/pools/BetSlipDialog";
import { DashboardView } from "@/components/pools/DashboardView";
import { useKyroAuth } from "@/lib/web3/auth-context";

const TICKERS = [
  "NVDA",
  "AAPL",
  "MSFT",
  "AMZN",
  "META",
  "TSLA",
  "GOOGL",
  "AMD",
];

const STEPS = [
  { num: "01", title: "Pick a ticker", desc: "Fixed consensus EPS & source." },
  { num: "02", title: "Back Beat or Miss", desc: "Parimutuel pools, zero house edge." },
  { num: "03", title: "Claim on-chain", desc: "Settled after 24h dispute window." },
];

export default function HomePage() {
  const { isConnected, accountUser, openAuthModal } = useKyroAuth();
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
    return (
      openPools.find((p) => p.ticker === "NVDA" && p.poolType === "standard") ??
      openPools[0]
    );
  }, [openPools]);

  if (isConnected) {
    return <DashboardView />;
  }

  const tickerLoop = [...TICKERS, ...TICKERS];

  return (
    <div className="space-y-12 py-4 sm:py-8">
      {/* First viewport: clean 60/40 product-first hero */}
      <section className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="min-w-0 lg:col-span-7">
          <h1
            className="kyro-fade-up text-[38px] font-bold leading-[1.06] tracking-[-0.035em] sm:text-[52px] lg:text-[58px]"
            style={{ color: "var(--text-primary)" }}
          >
            Trade earnings.
            <br />
            Beat or Miss.
          </h1>

          <p
            className="kyro-fade-up kyro-delay-1 mt-5 max-w-lg text-base leading-relaxed sm:text-[17px]"
            style={{ color: "var(--text-secondary)" }}
          >
            On-chain parimutuel prediction pools for tokenized stocks on
            Robinhood Chain.
          </p>

          <div className="kyro-fade-up kyro-delay-2 mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={openAuthModal}
              className="kyro-btn-primary w-full px-6 sm:w-auto"
            >
              <Wallet className="h-4 w-4" aria-hidden="true" />
              <span>{accountUser ? "Connect wallet & trade" : "Sign in & trade"}</span>
            </button>
            <Link
              href="/pools"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[10px] px-4 text-sm font-semibold transition-colors hover:opacity-80 sm:justify-start"
              style={{ color: "var(--text-primary)" }}
            >
              <span>Explore markets</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="kyro-card-reveal kyro-delay-2 min-w-0 lg:col-span-5">
          <HeroMarketMotion
            pool={heroPool}
            onSelectBet={(p, side) => setSelectedPool({ pool: p, side })}
          />
        </div>
      </section>

      {/* Subtle ticker marquee (pauses on hover & reduced motion) */}
      <div
        className="kyro-marquee-wrap overflow-hidden border-y py-3"
        style={{ borderColor: "var(--border-subtle)" }}
        aria-label="Tracked earnings tickers"
      >
        <div className="kyro-marquee-track items-center gap-10 pr-10">
          {tickerLoop.map((symbol, idx) => (
            <span
              key={`${symbol}-${idx}`}
              className="inline-flex items-center gap-2 font-mono text-xs font-semibold tracking-[0.12em]"
              style={{ color: "var(--text-caption)" }}
            >
              <span className="inline-flex h-6 w-8 shrink-0 items-center justify-center">
                <TickerLogo symbol={symbol} />
              </span>
              <span>{symbol}</span>
            </span>
          ))}
        </div>
      </div>

      {/* Minimal 3-step onboarding strip */}
      <section
        className="grid grid-cols-1 gap-6 sm:grid-cols-3 sm:gap-8"
        aria-label="How it works"
      >
        {STEPS.map((step, idx) => (
          <div
            key={step.num}
            className={`kyro-fade-up kyro-delay-${idx + 1} border-t pt-4`}
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <span
              className="font-mono text-xs font-semibold"
              style={{ color: "var(--text-muted)" }}
            >
              {step.num}
            </span>
            <h2
              className="mt-1.5 text-base font-semibold tracking-[-0.01em]"
              style={{ color: "var(--text-primary)" }}
            >
              {step.title}
            </h2>
            <p
              className="mt-1 text-sm"
              style={{ color: "var(--text-secondary)" }}
            >
              {step.desc}
            </p>
          </div>
        ))}
      </section>

      {/* Concise trust & testnet disclosure line */}
      <p
        className="text-xs leading-relaxed"
        style={{ color: "var(--text-muted)" }}
      >
        Robinhood Chain Testnet · Unaudited preview · Not real money or
        financial advice ·{" "}
        <Link
          href="/docs#eps-sources"
          className="underline underline-offset-2 hover:opacity-80"
          style={{ color: "var(--text-secondary)" }}
        >
          Settlement rules
        </Link>{" "}
        ·{" "}
        <Link
          href="/trust#status"
          className="underline underline-offset-2 hover:opacity-80"
          style={{ color: "var(--text-secondary)" }}
        >
          Status &amp; disclosures
        </Link>{" "}
        ·{" "}
        <Link
          href="/testers"
          className="underline underline-offset-2 hover:opacity-80"
          style={{ color: "var(--text-secondary)" }}
        >
          Testers guide
        </Link>
      </p>

      <BetSlipDialog
        pool={selectedPool?.pool ?? null}
        initialSide={selectedPool?.side ?? "beat"}
        open={Boolean(selectedPool)}
        onClose={() => setSelectedPool(null)}
      />
    </div>
  );
}
