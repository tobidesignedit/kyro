import type { PoolDTO } from "@kyro/shared";

/**
 * Differentiates standard USDC pools from $KYRO token-only pools when the same ticker
 * appears in both markets (e.g., "NVDA USDC pool" vs "NVDA $KYRO pool").
 */
export function getPoolDisplayTitle(
  pool: Pick<PoolDTO, "ticker" | "poolType">
): string {
  return `${pool.ticker} ${pool.poolType === "token" ? "$KYRO" : "USDC"} pool`;
}

/**
 * Short display label for the pool's settlement currency (e.g. "USDC" or "$KYRO").
 */
export function getPoolCurrencyLabel(
  pool: Pick<PoolDTO, "poolType" | "settlementSymbol">
): string {
  return pool.poolType === "token" || pool.settlementSymbol === "KYRO"
    ? "$KYRO"
    : "USDC";
}

/**
 * Formats a Unix epoch timestamp (seconds) into a compact unambiguous UTC label
 * for proof, quote, and EPS source provenance.
 */
export function formatUtcTimestamp(unixSec: number | null | undefined): string {
  if (!unixSec || !Number.isFinite(unixSec) || unixSec <= 0) {
    return "Timestamp unavailable";
  }
  const iso = new Date(unixSec * 1000).toISOString();
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;
}

/**
 * Formats a Unix epoch timestamp (seconds) into an ISO calendar date (YYYY-MM-DD UTC).
 */
export function formatUtcDate(unixSec: number | null | undefined): string {
  if (!unixSec || !Number.isFinite(unixSec) || unixSec <= 0) {
    return "TBD";
  }
  return new Date(unixSec * 1000).toISOString().slice(0, 10);
}

export const RULES_REVIEWED_AT = "2026-12-30 UTC";
