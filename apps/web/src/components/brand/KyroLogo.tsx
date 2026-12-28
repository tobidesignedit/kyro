import React from "react";
import { clsx } from "clsx";

export interface KyroLogoProps {
  variant?: "full" | "mark";
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZE_MAP = {
  sm: { icon: 20, text: "text-[18px]", gap: "gap-1.5" },
  md: { icon: 26, text: "text-[22px]", gap: "gap-2" },
  lg: { icon: 34, text: "text-[28px]", gap: "gap-2.5" },
} as const;

export function KyroLogo({
  variant = "full",
  size = "md",
  className,
}: KyroLogoProps) {
  const dims = SIZE_MAP[size];

  return (
    <span
      className={clsx(
        "inline-flex items-center select-none leading-none",
        dims.gap,
        className
      )}
    >
      <svg
        width={dims.icon}
        height={dims.icon}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden={variant === "full" ? true : undefined}
        role={variant === "mark" ? "img" : undefined}
        aria-label={variant === "mark" ? "kyro" : undefined}
        className="shrink-0"
      >
        <path
          fill="#00C805"
          d="M 30.94 5.06 Q 32.00 4.00 33.06 5.06 L 57.68 29.68 Q 58.35 30.35 57.73 31.08 L 57.49 31.35 Q 56.86 32.08 55.91 32.08 L 38.28 32.08 Q 36.78 32.08 35.72 31.02 L 30.94 26.24 Q 29.88 25.18 28.38 25.18 L 14.49 25.18 Q 13.65 25.18 13.12 24.52 L 12.92 24.27 Q 12.39 23.61 12.99 23.01 Z"
        />
        <path
          fill="#00C805"
          d="M 33.06 58.94 Q 32.00 60.00 30.94 58.94 L 6.32 34.32 Q 5.65 33.65 6.27 32.92 L 6.51 32.65 Q 7.14 31.92 8.09 31.92 L 25.72 31.92 Q 27.22 31.92 28.28 32.98 L 33.06 37.76 Q 34.12 38.82 35.62 38.82 L 49.51 38.82 Q 50.35 38.82 50.88 39.48 L 51.08 39.73 Q 51.61 40.39 51.01 40.99 Z"
        />
      </svg>
      {variant === "full" && (
        <span
          className={clsx(
            "font-sans font-bold lowercase tracking-[-0.045em] text-[#F3F6F9]",
            dims.text
          )}
        >
          kyro
        </span>
      )}
    </span>
  );
}
