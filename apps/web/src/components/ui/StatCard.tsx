import React from "react";
import { clsx } from "clsx";

export interface StatCardProps {
  label: string;
  value: string;
  hint?: string;
  accent?: "default" | "beat" | "miss" | "emerald" | "rose" | "warning" | "info";
  icon?: React.ReactNode;
  className?: string;
}

const VALUE_COLORS: Record<NonNullable<StatCardProps["accent"]>, string> = {
  default: "text-[#F3F6F9]",
  beat: "text-[#5CE08B]",
  emerald: "text-[#F3F6F9]",
  miss: "text-[#F48FB1]",
  rose: "text-[#F48FB1]",
  warning: "text-[#F4C46B]",
  info: "text-[#7DD3FC]",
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
        <span className="text-xs font-semibold uppercase tracking-[0.04em] text-[#A5B4C8]">
          {label}
        </span>
        {icon ? <span className="text-[#8A9AB0]">{icon}</span> : null}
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
        <p className="mt-1.5 text-[13px] leading-snug text-[#8A9AB0]">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
