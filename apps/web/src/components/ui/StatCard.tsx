import React from "react";
import { clsx } from "clsx";

export interface StatCardProps {
  label: string;
  value: string;
  hint?: string;
  accent?: "default" | "emerald" | "rose" | "warning" | "info";
  icon?: React.ReactNode;
  className?: string;
}

const VALUE_COLORS: Record<NonNullable<StatCardProps["accent"]>, string> = {
  default: "text-[#F3F6F9]",
  emerald: "text-[#00C805]",
  rose: "text-[#FF3C7E]",
  warning: "text-[#F59E0B]",
  info: "text-[#38BDF8]",
};

export function StatCard({
  label,
  value,
  hint,
  accent = "default",
  icon,
  className,
}: StatCardProps) {
  return (
    <div className={clsx("kyro-card p-5", className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-[0.04em] text-[#94A3B8]">
          {label}
        </span>
        {icon ? <span className="text-[#7A899E]">{icon}</span> : null}
      </div>
      <p
        className={clsx(
          "mt-2 font-mono text-2xl font-semibold leading-tight tabular-nums",
          VALUE_COLORS[accent]
        )}
      >
        {value}
      </p>
      {hint ? (
        <p className="mt-1.5 text-[13px] leading-snug text-[#7A899E]">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
