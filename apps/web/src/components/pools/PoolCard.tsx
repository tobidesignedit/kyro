"use client";

import React from "react";
import Link from "next/link";
import { formatCountdown, formatUsdc, type PoolDTO } from "@kyro/shared";
import { clsx } from "clsx";
import { Clock, TrendingDown, TrendingUp } from "lucide-react";
import { BeatMissBar } from "@/components/ui/BeatMissBar";
import {
  KyroPoolBadge,
  PoolStatePill,
  StatusPill,
} from "@/components/ui/StatusPill";
import { useNowSec } from "@/lib/web3/use-now";

export interface PoolCardProps {
  pool: PoolDTO;
  onSelectBet?: (pool: PoolDTO, side: "beat" | "miss") => void;
}

export function PoolCard({ pool, onSelectBet }: PoolCardProps) {
  const nowSec = useNowSec(1000);
  const isTokenPool = pool.poolType === "token";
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

  return (
    <article
      className={clsx(
        "flex flex-col justify-between p-5",
        isTokenPool ? "kyro-card-accent" : "kyro-card",
        "hover:border-[rgba(255,255,255,0.14)]"
      )}
    >
      <div>
        {/* Top row: ticker & badges */}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/pools/${pool.address}`}
                className="text-xl font-bold tracking-[-0.02em] text-[#F3F6F9] hover:text-[#00C805] focus-visible:outline-2 focus-visible:outline-[#00C805]"
              >
                {pool.ticker}
              </Link>
              <span className="text-xs font-medium text-[#7A899E]">
                {pool.quarterLabel}
              </span>
            </div>
            <p className="mt-0.5 truncate text-[13px] text-[#94A3B8]">
              {pool.company}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {isTokenPool ? <KyroPoolBadge /> : null}
            {pool.earlyAccessLabel ? (
              <StatusPill tone="info" className="uppercase tracking-[0.04em]">
                {pool.earlyAccessLabel}
              </StatusPill>
            ) : null}
            {!isTokenPool && !pool.earlyAccessLabel ? (
              <PoolStatePill state={pool.state} disputed={pool.disputed} />
            ) : null}
          </div>
        </div>

        {/* Metrics strip */}
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <div className="rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] px-3 py-2.5">
            <span className="block text-[11px] font-semibold uppercase tracking-[0.04em] text-[#7A899E]">
              Consensus EPS
            </span>
            <span className="mt-0.5 block font-mono text-sm font-medium tabular-nums text-[#F3F6F9]">
              {pool.consensusEps}
            </span>
          </div>
          <div className="rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] px-3 py-2.5">
            <span className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#7A899E]">
              <Clock className="h-3 w-3" aria-hidden="true" />
              {pool.state === "Open" ? "Locks in" : "Status"}
            </span>
            <span className="mt-0.5 block font-mono text-sm font-medium tabular-nums text-[#F3F6F9]">
              {lockDisplay}
            </span>
          </div>
        </div>

        {/* Beat / Miss split bar */}
        <BeatMissBar beatSharePct={pool.beatSharePct} className="mt-4" />

        {/* Plain-language parimutuel quote */}
        <div className="mt-3 flex flex-col gap-1 text-[12px] text-[#94A3B8]">
          <p>
            Beat win:{" "}
            <span className="font-mono font-medium tabular-nums text-[#00C805]">
              about {pool.quotes.beatPayoutPerUnit.toFixed(2)}
            </span>{" "}
            per 1 {pool.settlementSymbol}
            {" · "}Miss win:{" "}
            <span className="font-mono font-medium tabular-nums text-[#FF3C7E]">
              about {pool.quotes.missPayoutPerUnit.toFixed(2)}
            </span>
          </p>
          <p className="font-mono text-[11px] tabular-nums text-[#7A899E]">
            Pool: {poolTotalText}
            {isTokenPool && pool.boostedPrizePool > 0
              ? ` (+${Math.round(pool.boostedPrizePool).toLocaleString()} boost)`
              : ""}
            {" · "}
            {pool.bettorCount} traders
          </p>
        </div>
      </div>

      {/* Actions */}
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={!canBet}
          onClick={() => onSelectBet?.(pool, "beat")}
          className="kyro-btn-primary w-full"
        >
          <TrendingUp className="h-4 w-4" aria-hidden="true" />
          BEAT
        </button>
        <button
          type="button"
          disabled={!canBet}
          onClick={() => onSelectBet?.(pool, "miss")}
          className="kyro-btn-miss w-full"
        >
          <TrendingDown className="h-4 w-4" aria-hidden="true" />
          MISS
        </button>
      </div>
    </article>
  );
}
