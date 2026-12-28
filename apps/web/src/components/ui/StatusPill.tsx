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
  tone?: "default" | "beat" | "miss" | "warning" | "info" | "emerald" | "rose";
  children: React.ReactNode;
  className?: string;
}

const TONE_CLASSES: Record<NonNullable<StatusPillProps["tone"]>, string> = {
  default:
    "border-[rgba(255,255,255,0.16)] bg-[#151B22] text-[#E2E8F0]",
  beat:
    "border-[rgba(34,181,91,0.40)] bg-[rgba(34,181,91,0.14)] text-[#5CE08B]",
  miss:
    "border-[rgba(224,82,133,0.40)] bg-[rgba(224,82,133,0.14)] text-[#F48FB1]",
  emerald:
    "border-[rgba(34,181,91,0.40)] bg-[rgba(34,181,91,0.14)] text-[#5CE08B]",
  rose:
    "border-[rgba(224,82,133,0.40)] bg-[rgba(224,82,133,0.14)] text-[#F48FB1]",
  warning:
    "border-[rgba(240,178,74,0.36)] bg-[rgba(240,178,74,0.12)] text-[#F4C46B]",
  info:
    "border-[rgba(96,194,240,0.34)] bg-[rgba(96,194,240,0.12)] text-[#7DD3FC]",
};

export function StatusPill({
  tone = "default",
  children,
  className,
}: StatusPillProps) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold leading-none whitespace-nowrap",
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
        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
        Disputed
      </StatusPill>
    );
  }
  switch (state) {
    case "Open":
      // Neutral styling so green is strictly reserved for BEAT outcomes.
      return (
        <StatusPill tone="default">
          <Radio className="h-3.5 w-3.5 text-[#A5B4C8]" aria-hidden="true" />
          Open
        </StatusPill>
      );
    case "Locked":
      return (
        <StatusPill tone="info">
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          Locked
        </StatusPill>
      );
    case "Resolving":
      return (
        <StatusPill tone="warning">
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          Resolving
        </StatusPill>
      );
    case "Settled":
      return (
        <StatusPill tone="default">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          Settled
        </StatusPill>
      );
    case "Cancelled":
      return (
        <StatusPill tone="default">
          <Ban className="h-3.5 w-3.5" aria-hidden="true" />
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
      <StatusPill tone="beat" className="uppercase tracking-[0.04em]">
        <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
        {label ?? "BEAT"}
      </StatusPill>
    );
  }
  if (outcome === "Miss") {
    return (
      <StatusPill tone="miss" className="uppercase tracking-[0.04em]">
        <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />
        {label ?? "MISS"}
      </StatusPill>
    );
  }
  return <StatusPill tone="default">{label ?? "Pending"}</StatusPill>;
}

export function KyroPoolBadge() {
  return (
    <StatusPill tone="info" className="uppercase tracking-[0.04em]">
      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
      $KYRO pool
    </StatusPill>
  );
}
