"use client";

import React from "react";
import Link from "next/link";
import type { PoolDTO } from "@kyro/shared";
import { ArrowUpRight } from "lucide-react";

export interface HeroMarketMotionProps {
  pool: PoolDTO | null;
  onSelectBet?: (pool: PoolDTO, side: "beat" | "miss") => void;
}

export function HeroMarketMotion({ pool, onSelectBet }: HeroMarketMotionProps) {
  const isLive = Boolean(pool);
  const ticker = pool?.ticker ?? "NVDA";
  const subtitle = pool
    ? `${pool.poolType === "token" ? "$KYRO pool" : "USDC pool"} · Live on testnet`
    : "Illustrative preview · Testnet";

  const beatTotal = pool?.beatTotal ?? 0;
  const missTotal = pool?.missTotal ?? 0;
  const totalLiquidity = beatTotal + missTotal;

  const beatPct =
    pool && totalLiquidity > 0
      ? Math.round((beatTotal / totalLiquidity) * 100)
      : pool
        ? 50
        : 58;
  const missPct = 100 - beatPct;

  const currencyLabel = pool?.poolType === "token" ? "KYRO" : "USDC";

  return (
    <div
      className="kyro-card relative overflow-hidden p-5 sm:p-6"
      style={{
        backgroundColor: "var(--bg-card)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {/* Top header */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <p
            className="text-xs font-semibold uppercase tracking-[0.06em]"
            style={{ color: "var(--text-caption)" }}
          >
            {subtitle}
          </p>
          <div className="mt-1 flex items-baseline gap-2.5">
            <span
              className="text-2xl font-bold tracking-[-0.03em]"
              style={{ color: "var(--text-primary)" }}
            >
              {ticker}
            </span>
            <span
              className="text-sm font-medium"
              style={{ color: "var(--text-secondary)" }}
            >
              Earnings Beat / Miss
            </span>
          </div>
        </div>
        {pool ? (
          <Link
            href={`/pools/${pool.address}`}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-[8px] px-2 text-xs font-semibold transition-colors hover:opacity-80"
            style={{ color: "var(--text-secondary)" }}
          >
            View
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        ) : null}
      </div>

      {/* Big tabular probability readout */}
      <div className="mt-5 flex items-end justify-between gap-4">
        <div>
          <p
            className="text-xs font-semibold uppercase tracking-[0.05em]"
            style={{ color: "var(--beat-green-text)" }}
          >
            Beat share
          </p>
          <p
            className="font-mono text-[44px] font-bold leading-none tracking-[-0.04em] tabular-nums sm:text-[52px]"
            style={{ color: "var(--beat-green-text)" }}
          >
            {beatPct}%
          </p>
        </div>
        <div className="text-right">
          <p
            className="text-xs font-semibold uppercase tracking-[0.05em]"
            style={{ color: "var(--miss-rose-text)" }}
          >
            Miss share
          </p>
          <p
            className="font-mono text-2xl font-semibold leading-none tracking-[-0.03em] tabular-nums"
            style={{ color: "var(--miss-rose-text)" }}
          >
            {missPct}%
          </p>
        </div>
      </div>

      {/* Animated SVG curve (clearly marked illustrative) */}
      <div className="mt-4">
        <svg
          viewBox="0 0 360 110"
          className="h-[104px] w-full overflow-visible"
          role="img"
          aria-label="Illustrative Beat probability curve"
        >
          <defs>
            <linearGradient id="kyroHeroArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--beat-green)" stopOpacity="0.22" />
              <stop offset="100%" stopColor="var(--beat-green)" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Subtle horizontal guide lines */}
          <line
            x1="0"
            y1="25"
            x2="360"
            y2="25"
            stroke="var(--border-subtle)"
            strokeDasharray="4 4"
          />
          <line
            x1="0"
            y1="58"
            x2="360"
            y2="58"
            stroke="var(--border-subtle)"
            strokeDasharray="4 4"
          />
          <line
            x1="0"
            y1="91"
            x2="360"
            y2="91"
            stroke="var(--border-subtle)"
            strokeDasharray="4 4"
          />

          {/* Area fill */}
          <path
            d="M 0 78 C 38 72, 62 60, 102 64 C 142 68, 168 42, 212 46 C 254 50, 286 24, 344 20 L 344 106 L 0 106 Z"
            fill="url(#kyroHeroArea)"
          />

          {/* Animated line */}
          <path
            d="M 0 78 C 38 72, 62 60, 102 64 C 142 68, 168 42, 212 46 C 254 50, 286 24, 344 20"
            fill="none"
            stroke="var(--beat-green)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="kyro-curve-line"
          />

          {/* Pulsing live endpoint */}
          <circle
            cx="344"
            cy="20"
            r="9"
            fill="var(--beat-green)"
            className="kyro-pulse-ring"
          />
          <circle
            cx="344"
            cy="20"
            r="4"
            fill="var(--beat-green)"
            stroke="var(--bg-card)"
            strokeWidth="2"
          />
        </svg>

        <div
          className="mt-1 flex items-center justify-between text-xs"
          style={{ color: "var(--text-muted)" }}
        >
          <span>Illustrative curve</span>
          {isLive ? (
            <span className="font-mono tabular-nums" style={{ color: "var(--text-secondary)" }}>
              {totalLiquidity.toLocaleString()} {currencyLabel} pool
            </span>
          ) : (
            <span>Awaiting live pools</span>
          )}
        </div>
      </div>

      {/* Beat / Miss split bar */}
      <div
        className="kyro-bar-shimmer mt-4 flex h-2 w-full overflow-hidden rounded-full"
        style={{ backgroundColor: "var(--bg-elevated)" }}
      >
        <div
          className="kyro-bar-beat h-full"
          style={{
            width: `${beatPct}%`,
            backgroundColor: "var(--beat-green)",
          }}
        />
        <div
          className="kyro-bar-miss h-full"
          style={{
            width: `${missPct}%`,
            backgroundColor: "var(--miss-rose)",
          }}
        />
      </div>

      {/* Actions */}
      {pool && onSelectBet ? (
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onSelectBet(pool, "beat")}
            className="kyro-btn-beat w-full justify-between"
          >
            <span>Beat</span>
            <span className="font-mono text-xs tabular-nums">
              {beatTotal} {currencyLabel}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onSelectBet(pool, "miss")}
            className="kyro-btn-miss w-full justify-between"
          >
            <span>Miss</span>
            <span className="font-mono text-xs tabular-nums">
              {missTotal} {currencyLabel}
            </span>
          </button>
        </div>
      ) : (
        <div className="mt-5">
          <Link href="/pools" className="kyro-btn-secondary w-full justify-center">
            Browse markets
          </Link>
        </div>
      )}
    </div>
  );
}
