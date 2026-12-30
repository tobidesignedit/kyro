export type EarningsOutcome = "Beat" | "Miss";
export const DEFAULT_TRADE_AMOUNT = "";

export interface EarningsHistoryInput {
  period?: string | null;
  actual?: number | null;
  estimate?: number | null;
  year?: number | null;
  quarter?: number | null;
}

export interface EarningsQuarter {
  period: string;
  actual: number;
  estimate: number | null;
  outcome: EarningsOutcome | null;
}

function periodOrder(period: string): number | null {
  const date = Date.parse(period);
  if (Number.isFinite(date)) return date;
  const quarter = /^Q([1-4])\s+(\d{4})$/i.exec(period);
  if (!quarter) return null;
  return Number(quarter[2]) * 4 + Number(quarter[1]);
}

export function classifyEpsOutcome(
  actual: number | null | undefined,
  expected: number | null | undefined
): EarningsOutcome | null {
  if (
    typeof actual !== "number" ||
    !Number.isFinite(actual) ||
    typeof expected !== "number" ||
    !Number.isFinite(expected)
  ) {
    return null;
  }
  return actual > expected ? "Beat" : "Miss";
}

export function normalizeLastFourQuarters(
  rows: readonly EarningsHistoryInput[]
): EarningsQuarter[] {
  const byPeriod = new Map<string, EarningsQuarter>();
  for (const row of rows) {
    const period =
      row.period?.trim() ||
      (row.year && row.quarter ? `Q${row.quarter} ${row.year}` : "");
    if (
      !period ||
      typeof row.actual !== "number" ||
      !Number.isFinite(row.actual)
    ) {
      continue;
    }
    const estimate =
      typeof row.estimate === "number" && Number.isFinite(row.estimate)
        ? row.estimate
        : null;
    byPeriod.set(period, {
      period,
      actual: row.actual,
      estimate,
      outcome: classifyEpsOutcome(row.actual, estimate),
    });
  }

  return [...byPeriod.values()]
    .sort((a, b) => {
      const orderA = periodOrder(a.period);
      const orderB = periodOrder(b.period);
      if (orderA !== null && orderB !== null) return orderB - orderA;
      return b.period.localeCompare(a.period);
    })
    .slice(0, 4);
}

export function formatTraderCount(count: number): string {
  return `${count} ${count === 1 ? "trader" : "traders"}`;
}

export type TradeAmountIssue =
  | "empty"
  | "invalid"
  | "zero"
  | "over-balance"
  | null;

export function validateTradeAmount(
  raw: string,
  balance: number,
  balanceKnown: boolean
): TradeAmountIssue {
  if (!raw.trim()) return "empty";
  const amount = Number(raw);
  if (!Number.isFinite(amount) || amount < 0) return "invalid";
  if (amount === 0) return "zero";
  if (balanceKnown && amount > balance) return "over-balance";
  return null;
}
