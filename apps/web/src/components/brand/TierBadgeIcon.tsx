import React from "react";
import { clsx } from "clsx";

export type TierLevel = 1 | 2 | 3 | 4;
export type TierBadgeSize = 24 | 48 | 128;

export const TIER_META: Record<
  TierLevel,
  {
    name: string;
    slug: "scout" | "runner" | "operator" | "apex";
    accent: string;
    threshold: string;
    perk: string;
  }
> = {
  1: {
    name: "Scout",
    slug: "scout",
    accent: "#86AD8E",
    threshold: "$0",
    perk: "5% bonus · $500 max",
  },
  2: {
    name: "Runner",
    slug: "runner",
    accent: "#00C805",
    threshold: "$1,000",
    perk: "7% bonus · 10% fee off",
  },
  3: {
    name: "Operator",
    slug: "operator",
    accent: "#00C805",
    threshold: "$10,000",
    perk: "10% bonus · 1h early",
  },
  4: {
    name: "Apex",
    slug: "apex",
    accent: "#FF3C7E",
    threshold: "$50,000",
    perk: "12% bonus · 24h early",
  },
};

export interface TierBadgeIconProps {
  tier: TierLevel;
  size?: TierBadgeSize;
  locked?: boolean;
  isTeamGranted?: boolean;
  showLabel?: boolean;
  className?: string;
}

export function TierBadgeIcon({
  tier,
  size = 24,
  locked = false,
  isTeamGranted = false,
  showLabel = false,
  className,
}: TierBadgeIconProps) {
  const meta = TIER_META[tier];
  const src = `/badges/${meta.slug}${locked ? "-locked" : ""}.svg`;
  const showInlineMeta = showLabel || isTeamGranted;

  if (!showInlineMeta) {
    return (
      <img
        src={src}
        alt={`${meta.name} tier badge${locked ? " (locked)" : ""}`}
        width={size}
        height={size}
        className={clsx("inline-block shrink-0 select-none", className)}
      />
    );
  }

  return (
    <span
      className={clsx(
        "inline-flex items-center",
        size === 24 ? "gap-1.5" : size === 48 ? "gap-2.5" : "flex-col gap-2 text-center",
        className
      )}
    >
      <img
        src={src}
        alt={`${meta.name} tier badge${locked ? " (locked)" : ""}${isTeamGranted ? ", granted by Team" : ""}`}
        width={size}
        height={size}
        className="shrink-0 select-none"
      />
      <span
        className={clsx(
          "inline-flex items-center gap-1.5",
          size === 128 && "justify-center"
        )}
      >
        {showLabel && (
          <span
            className={clsx(
              "font-semibold tracking-[-0.01em]",
              size === 24 ? "text-xs" : "text-sm",
              locked ? "text-[#94A3B8]" : "text-[#F3F6F9]"
            )}
          >
            {meta.name}
          </span>
        )}
        {isTeamGranted && !locked && (
          <span className="inline-flex items-center rounded-full border border-[rgba(0,200,5,0.32)] bg-[rgba(0,200,5,0.12)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.05em] leading-none text-[#00C805]">
            Team
          </span>
        )}
      </span>
    </span>
  );
}
