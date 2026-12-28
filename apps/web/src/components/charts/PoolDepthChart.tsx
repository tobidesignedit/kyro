"use client";

import React, { useMemo } from "react";
import { estimatePayoutPerUnit, formatUsdc } from "@kyro/shared";

export interface PoolDepthChartProps {
  beatTotal: number;
  missTotal: number;
  settlementSymbol: "USDC" | "KYRO";
  protocolFeeBps: number;
  tierDiscountBps: number;
  boostedPrizePool?: number;
}

/**
 * Pure-SVG parimutuel pool depth & marginal payout curve visualization.
 * Zero heavy charting library overhead, crisp tabular typography, obsidian styling.
 */
export function PoolDepthChart({
  beatTotal,
  missTotal,
  settlementSymbol,
  protocolFeeBps,
  tierDiscountBps,
  boostedPrizePool = 0,
}: PoolDepthChartProps) {
  const total = Math.max(1, beatTotal + missTotal);
  const beatPct = Math.round((beatTotal / total) * 100);
  const missPct = 100 - beatPct;
  const maxSide = Math.max(1, beatTotal, missTotal);

  const curveData = useMemo(() => {
    const stakes = [50, 250, 500, 1000, 2500, 5000];
    const points = stakes.map((stake) => {
      const beatMult = estimatePayoutPerUnit(
        true,
        beatTotal + stake,
        missTotal,
        protocolFeeBps,
        tierDiscountBps,
        boostedPrizePool
      );
      const missMult = estimatePayoutPerUnit(
        false,
        beatTotal,
        missTotal + stake,
        protocolFeeBps,
        tierDiscountBps,
        boostedPrizePool
      );
      return { stake, beatMult, missMult };
    });
    const maxY = Math.max(
      2.2,
      ...points.map((p) => Math.max(p.beatMult, p.missMult))
    );
    return { points, maxY: Math.ceil(maxY * 10) / 10 };
  }, [beatTotal, missTotal, protocolFeeBps, tierDiscountBps, boostedPrizePool]);

  const w = 560;
  const h = 156;
  const padL = 44;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;
  const minY = 1.0;
  const ySpan = Math.max(0.5, curveData.maxY - minY);

  const xAt = (idx: number) =>
    padL + (idx / Math.max(1, curveData.points.length - 1)) * innerW;
  const yAt = (val: number) =>
    padT + innerH - Math.min(1, Math.max(0, (val - minY) / ySpan)) * innerH;

  const beatPath = curveData.points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${xAt(i).toFixed(1)} ${yAt(p.beatMult).toFixed(1)}`)
    .join(" ");
  const missPath = curveData.points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${xAt(i).toFixed(1)} ${yAt(p.missMult).toFixed(1)}`)
    .join(" ");

  const formatPoolAmt = (val: number) =>
    settlementSymbol === "USDC"
      ? formatUsdc(val, { decimals: 0 })
      : `${Math.round(val).toLocaleString()} KYRO`;

  return (
    <div className="kyro-card p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-[#F3F6F9]">
            Pool liquidity &amp; payout curve
          </h2>
          <p className="mt-0.5 text-[12px] text-[#7A899E]">
            Estimated payout per 1 {settlementSymbol} as new stake enters either side.
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.04em]">
          <span className="inline-flex items-center gap-1.5 text-[#00C805]">
            <span className="h-2 w-2 rounded-full bg-[#00C805]" aria-hidden="true" />
            BEAT
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#FF3C7E]">
            <span className="h-2 w-2 rounded-full bg-[#FF3C7E]" aria-hidden="true" />
            MISS
          </span>
        </div>
      </div>

      {/* Horizontal stepped depth bars */}
      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] p-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold uppercase tracking-[0.04em] text-[#00C805]">
              BEAT Liquidity
            </span>
            <span className="font-mono font-medium tabular-nums text-[#F3F6F9]">
              {formatPoolAmt(beatTotal)} ({beatPct}%)
            </span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#0F1318]">
            <div
              className="h-full rounded-full bg-[#00C805]"
              style={{ width: `${Math.max(4, Math.round((beatTotal / maxSide) * 100))}%` }}
            />
          </div>
        </div>

        <div className="rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] p-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold uppercase tracking-[0.04em] text-[#FF3C7E]">
              MISS Liquidity
            </span>
            <span className="font-mono font-medium tabular-nums text-[#F3F6F9]">
              {formatPoolAmt(missTotal)} ({missPct}%)
            </span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#0F1318]">
            <div
              className="h-full rounded-full bg-[#FF3C7E]"
              style={{ width: `${Math.max(4, Math.round((missTotal / maxSide) * 100))}%` }}
            />
          </div>
        </div>
      </div>

      {/* Pure-SVG payout multiplier curve */}
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${w} ${h}`}
          role="img"
          aria-label="Estimated Beat and Miss payout multiplier curve by added stake size"
          className="h-auto w-full min-w-[320px]"
        >
          {/* Horizontal grid ticks */}
          {[0, 0.5, 1].map((t) => {
            const val = minY + ySpan * t;
            const y = padT + innerH - t * innerH;
            return (
              <g key={t}>
                <line
                  x1={padL}
                  y1={y}
                  x2={w - padR}
                  y2={y}
                  stroke="rgba(255,255,255,0.08)"
                  strokeDasharray={t === 0 ? undefined : "3 4"}
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="#7A899E"
                  fontSize="10"
                  fontFamily="var(--font-mono), monospace"
                >
                  {val.toFixed(1)}x
                </text>
              </g>
            );
          })}

          {/* Curves */}
          <path
            d={beatPath}
            fill="none"
            stroke="#00C805"
            strokeWidth="2.25"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <path
            d={missPath}
            fill="none"
            stroke="#FF3C7E"
            strokeWidth="2.25"
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          {/* Data dots & X-axis labels */}
          {curveData.points.map((p, i) => {
            const cx = xAt(i);
            return (
              <g key={p.stake}>
                <circle
                  cx={cx}
                  cy={yAt(p.beatMult)}
                  r="3"
                  fill="#00C805"
                />
                <circle
                  cx={cx}
                  cy={yAt(p.missMult)}
                  r="3"
                  fill="#FF3C7E"
                />
                <text
                  x={cx}
                  y={h - 6}
                  textAnchor="middle"
                  fill="#7A899E"
                  fontSize="10"
                  fontFamily="var(--font-mono), monospace"
                >
                  +{p.stake >= 1000 ? `${p.stake / 1000}k` : p.stake}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
