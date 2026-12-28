"use client";

import { useEffect, useState } from "react";

/**
 * Hydration-safe ticking unix timestamp in seconds.
 * Starts at `null` on SSR/first render so server and client HTML match cleanly.
 */
export function useNowSec(intervalMs = 1000): number | null {
  const [nowSec, setNowSec] = useState<number | null>(null);

  useEffect(() => {
    setNowSec(Math.floor(Date.now() / 1000));
    const timer = window.setInterval(() => {
      setNowSec(Math.floor(Date.now() / 1000));
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);

  return nowSec;
}

export function formatShortDate(unixSec: number): string {
  if (!Number.isFinite(unixSec) || unixSec <= 0) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(new Date(unixSec * 1000)) + " UTC";
}

export function formatDayMonth(unixSec: number): string {
  if (!Number.isFinite(unixSec) || unixSec <= 0) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(unixSec * 1000));
}
