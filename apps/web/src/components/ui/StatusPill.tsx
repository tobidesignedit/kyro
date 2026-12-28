import React from "react";
import type { PoolOutcome, PoolState } from "@kyro/shared";
import { clsx } from "clsx";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  Lock,
  Radio,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from "lucide-react";

export interface StatusPillProps {
  tone?: "default" | "emerald" | "rose" | "warning" | "info";
  children: React.ReactNode;
  className?: string;
}

const TONE_CLASSES: Record<NonNullable<StatusPillProps["tone"]>, string> = {
  default:
    "border-[rgba(255,255,255,0.08)] bg-[#151B22] text-[#94A3B8]",
  emerald:
    "border-[rgba(0,200,5,0.32)] bg-[rgba(0,200,5,0.12)] text-[#00C805]",
  rose:
    "border-[rgba(255,60,126,0.32)] bg-[rgba(255,60,126,0.12)] text-[#FF3C7E]",
  warning:
    "border-[rgba(245,158,11,0.32)] bg-[rgba(245,158,11,0.12)] text-[#F59E0B]",
  info:
    "border-[rgba(56,189,248,0.32)] bg-[rgba(56,189,248,0.12)] text-[#38BDF8]",
};

export function StatusPill({
  tone = "default",
  children,
  className,
}: StatusPillProps) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-none whitespace-nowrap",
        TONE_CLASSES[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

export function PoolStatePill({
  state,
  disputed = false,
}: {
  state: PoolState;
  disputed?: boolean;
}) {
  if (disputed) {
    return (
      <StatusPill tone="warning">
        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
        Disputed
      </StatusPill>
    );
  }
  switch (state) {
    case "Open":
      return (
        <StatusPill tone="emerald">
          <Radio className="h-3 w-3" aria-hidden="true" />
          Open
        </StatusPill>
      );
    case "Locked":
      return (
        <StatusPill tone="info">
          <Lock className="h-3 w-3" aria-hidden="true" />
          Locked
        </StatusPill>
      );
    case "Resolving":
      return (
        <StatusPill tone="warning">
          <Clock className="h-3 w-3" aria-hidden="true" />
          Resolving
        </StatusPill>
      );
    case "Settled":
      return (
        <StatusPill tone="default">
          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
          Settled
        </StatusPill>
      );
    case "Cancelled":
      return (
        <StatusPill tone="default">
          <Ban className="h-3 w-3" aria-hidden="true" />
          Cancelled
        </StatusPill>
      );
  }
}

export function OutcomeBadge({
  outcome,
  label,
}: {
  outcome: PoolOutcome | "Beat" | "Miss";
  label?: string;
}) {
  if (outcome === "Beat") {
    return (
      <StatusPill tone="emerald" className="uppercase tracking-[0.04em]">
        <TrendingUp className="h-3 w-3" aria-hidden="true" />
        {label ?? "BEAT"}
      </StatusPill>
    );
  }
  if (outcome === "Miss") {
    return (
      <StatusPill tone="rose" className="uppercase tracking-[0.04em]">
        <TrendingDown className="h-3 w-3" aria-hidden="true" />
        {label ?? "MISS"}
      </StatusPill>
    );
  }
  return <StatusPill tone="default">{label ?? "Pending"}</StatusPill>;
}

export function KyroPoolBadge() {
  return (
    <StatusPill tone="emerald" className="uppercase tracking-[0.05em]">
      <Sparkles className="h-3 w-3" aria-hidden="true" />
      $KYRO POOL
    </StatusPill>
  );
}
