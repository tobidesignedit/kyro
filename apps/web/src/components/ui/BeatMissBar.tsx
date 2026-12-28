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
      <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px] font-semibold tracking-[0.04em]">
        <span className="font-mono tabular-nums text-[#00C805]">
          BEAT {safeBeat}%
        </span>
        <span className="font-mono tabular-nums text-[#FF3C7E]">
          {safeMiss}% MISS
        </span>
      </div>
      <div
        role="img"
        aria-label={`Beat ${safeBeat} percent, Miss ${safeMiss} percent`}
        className={clsx(
          "flex w-full overflow-hidden rounded-full bg-[#1B222C]",
          compact ? "h-1.5" : "h-2"
        )}
      >
        <div
          className="h-full bg-[#00C805] transition-[width] duration-150"
          style={{ width: `${safeBeat}%` }}
        />
        <div
          className="h-full bg-[#FF3C7E] transition-[width] duration-150"
          style={{ width: `${safeMiss}%` }}
        />
      </div>
    </div>
  );
}
