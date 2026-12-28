import React from "react";
import { clsx } from "clsx";

export interface BeatMissBarProps {
  beatSharePct: number;
  compact?: boolean;
  className?: string;
}

export function BeatMissBar({
  beatSharePct,
  compact = false,
  className,
}: BeatMissBarProps) {
  const safeBeat = Math.max(0, Math.min(100, Math.round(beatSharePct)));
  const safeMiss = 100 - safeBeat;

  return (
    <div className={clsx("w-full", className)}>
      <div className="mb-1.5 flex items-center justify-between gap-2 text-xs font-semibold tracking-[0.03em]">
        <span className="font-mono tabular-nums text-[#5CE08B]">
          BEAT {safeBeat}%
        </span>
        <span className="font-mono tabular-nums text-[#F48FB1]">
          {safeMiss}% MISS
        </span>
      </div>
      <div
        role="img"
        aria-label={`Beat ${safeBeat} percent, Miss ${safeMiss} percent`}
        className={clsx(
          "kyro-bar-shimmer flex w-full overflow-hidden rounded-full bg-[#1B222C]",
          compact ? "h-2" : "h-2.5"
        )}
      >
        <div
          className="kyro-bar-beat h-full bg-[#22B55B] transition-[width] duration-500 ease-out"
          style={{ width: `${safeBeat}%` }}
        />
        <div
          className="kyro-bar-miss h-full bg-[#E05285] transition-[width] duration-500 ease-out"
          style={{ width: `${safeMiss}%` }}
        />
      </div>
    </div>
  );
}
