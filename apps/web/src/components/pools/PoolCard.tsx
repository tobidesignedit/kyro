"use client";

import React from "react";
import Link from "next/link";
import {
  formatCountdown,
  formatTraderCount,
  formatUsdc,
  type PoolDTO,
} from "@kyro/shared";
import { clsx } from "clsx";
import { Clock, TrendingDown, TrendingUp } from "lucide-react";
import { TickerLogo } from "@/components/brand/TickerLogo";
import { BeatMissBar } from "@/components/ui/BeatMissBar";
import {
  KyroPoolBadge,
  PoolStatePill,
  StatusPill,
} from "@/components/ui/StatusPill";
import {
  formatUtcTimestamp,
  getPoolCurrencyLabel,
  getPoolDisplayTitle,
} from "@/lib/pools/format";
import { useNowSec } from "@/lib/web3/use-now";

export interface PoolCardProps {
  pool: PoolDTO;
  onSelectBet?: (pool: PoolDTO, side: "beat" | "miss") => void;
  eyebrow?: string;
}

export function PoolCard({ pool, onSelectBet, eyebrow }: PoolCardProps) {
  const nowSec = useNowSec(1000);
  const isTokenPool = pool.poolType === "token";
  const currencyLabel = getPoolCurrencyLabel(pool);
  const displayTitle = getPoolDisplayTitle(pool);
  const canBet = pool.state === "Open" && (nowSec === null || nowSec < pool.lockTime);

  const lockDisplay =
    nowSec === null
      ? "—"
      : pool.state === "Open"
        ? formatCountdown(pool.lockTime, nowSec)
        : pool.state;

  const poolTotalText = isTokenPool
    ? `${Math.round(pool.totalPool).toLocaleString()} KYRO`
    : formatUsdc(pool.totalPool, { decimals: 0 });

  const updatedLabel = formatUtcTimestamp(pool.updatedAt);

  return (
    <article
      className={clsx(
        "flex flex-col justify-between p-5",
        isTokenPool ? "kyro-card-accent" : "kyro-card",
        "hover:border-[rgba(255,255,255,0.18)]"
      )}
    >
      <div>
        {eyebrow ? (
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.05em] text-[#8A9AB0]">
            {eyebrow}
          </p>
        ) : null}

        {/* Top row: differentiated title & status pills */}
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div className="min-w-0">
            <Link
              href={`/pools/${pool.address}`}
              className="inline-flex items-center gap-2 rounded-[6px] text-lg font-bold leading-snug tracking-[-0.02em] text-[#F3F6F9] hover:text-white"
            >
              <span className="inline-flex h-6 w-8 shrink-0 items-center justify-center">
                <TickerLogo symbol={pool.ticker} />
              </span>
              {displayTitle}
            </Link>
            <p className="mt-0.5 truncate text-sm text-[#A5B4C8]">
              {pool.company} · <span className="text-[#8A9AB0]">{pool.quarterLabel}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {isTokenPool ? <KyroPoolBadge /> : null}
            {pool.earlyAccessLabel ? (
              <StatusPill tone="info" className="uppercase tracking-[0.03em]">
                {pool.earlyAccessLabel}
              </StatusPill>
            ) : null}
            <PoolStatePill state={pool.state} disputed={pool.disputed} />
          </div>
        </div>

        {/* Metrics strip */}
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <div className="rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] px-3 py-2.5">
            <span className="block text-xs font-semibold uppercase tracking-[0.03em] text-[#8A9AB0]">
              Consensus EPS
            </span>
            <span className="mt-0.5 block font-mono text-[15px] font-semibold tabular-nums text-[#F3F6F9]">
              {pool.consensusEps}
            </span>
          </div>
          <div className="rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] px-3 py-2.5">
            <span className="flex items-center gap-1 text-xs font-semibold uppercase tracking-[0.03em] text-[#8A9AB0]">
              <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {pool.state === "Open" ? "Locks in" : "Status"}
            </span>
            <span className="mt-0.5 block font-mono text-[15px] font-semibold tabular-nums text-[#F3F6F9]">
              {lockDisplay}
            </span>
          </div>
        </div>

        {/* Beat / Miss split bar */}
        <BeatMissBar beatSharePct={pool.beatSharePct} className="mt-4" />

        {/* Plain-language parimutuel payout block (13px min, white semibold numbers) */}
        <div className="mt-4 space-y-2 rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#11161D] px-3.5 py-3">
          <div className="grid grid-cols-1 gap-1.5 text-[13px] leading-[1.4] text-[#A5B4C8] sm:grid-cols-2 sm:gap-3">
            <p className="flex flex-wrap items-baseline justify-between gap-1 sm:flex-col sm:justify-start sm:gap-0.5">
              <span>Beat est. payout</span>
              <span className="font-mono text-[13px] font-semibold tabular-nums text-[#F3F6F9]">
                ~{pool.quotes.beatPayoutPerUnit.toFixed(2)}×{" "}
                <span className="font-sans font-normal text-[#A5B4C8]">
                  / 1 {pool.settlementSymbol}
                </span>
              </span>
            </p>
            <p className="flex flex-wrap items-baseline justify-between gap-1 sm:flex-col sm:justify-start sm:gap-0.5">
              <span>Miss est. payout</span>
              <span className="font-mono text-[13px] font-semibold tabular-nums text-[#F3F6F9]">
                ~{pool.quotes.missPayoutPerUnit.toFixed(2)}×{" "}
                <span className="font-sans font-normal text-[#A5B4C8]">
                  / 1 {pool.settlementSymbol}
                </span>
              </span>
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-[rgba(255,255,255,0.07)] pt-2 text-xs text-[#8A9AB0]">
            <span className="tabular-nums">
              Pool{" "}
              <span className="font-mono font-semibold text-[#F3F6F9]">
                {poolTotalText}
              </span>
              {isTokenPool && pool.boostedPrizePool > 0 ? (
                <span>
                  {" "}
                  (+
                  <span className="font-mono font-semibold text-[#F3F6F9]">
                    {Math.round(pool.boostedPrizePool).toLocaleString()}
                  </span>{" "}
                  boost)
                </span>
              ) : null}
              {" · "}
              <span className="font-mono font-semibold text-[#F3F6F9]">
                {formatTraderCount(pool.bettorCount)}
              </span>
              {pool.bettorCount === 0 && pool.totalPool > 0 ? (
                <span> · Seed/creator liquidity</span>
              ) : null}
            </span>
          </div>
        </div>

        {/* Source & timestamp proof link */}
        <p className="mt-2.5 break-words text-xs leading-snug text-[#8A9AB0] [overflow-wrap:anywhere]">
          EPS source:{" "}
          <Link
            href="/docs#eps-sources"
            className="break-all font-medium text-[#A5B4C8] underline decoration-white/25 underline-offset-2 hover:text-[#F3F6F9]"
          >
            {pool.dataSource}
          </Link>
          {" · "}
          <span className="font-mono tabular-nums">{updatedLabel}</span>
        </p>
      </div>

      {/* Actions: dark-tinted BEAT/MISS buttons with currency sublabel */}
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={!canBet}
          onClick={() => onSelectBet?.(pool, "beat")}
          className="kyro-btn-beat min-h-[50px] w-full flex-col gap-0.5 py-2"
        >
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
            <TrendingUp className="h-4 w-4" aria-hidden="true" />
            BEAT
          </span>
          <span className="font-mono text-xs font-medium text-[#A5B4C8]">
            {currencyLabel}
          </span>
        </button>
        <button
          type="button"
          disabled={!canBet}
          onClick={() => onSelectBet?.(pool, "miss")}
          className="kyro-btn-miss min-h-[50px] w-full flex-col gap-0.5 py-2"
        >
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
            <TrendingDown className="h-4 w-4" aria-hidden="true" />
            MISS
          </span>
          <span className="font-mono text-xs font-medium text-[#A5B4C8]">
            {currencyLabel}
          </span>
        </button>
      </div>
    </article>
  );
}
