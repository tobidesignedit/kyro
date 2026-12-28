import type { EarningsCalendarItemDTO } from "@kyro/shared";
import { getKyroStore } from "./db/store";

interface CachedEarnings {
  fetchedAt: number;
  items: EarningsCalendarItemDTO[];
}

const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
let cachedEarnings: CachedEarnings | null = null;

interface CuratedMeta {
  ticker: string;
  company: string;
  sector: string;
  quarterLabel: string;
  daysOffset: number;
  consensusEps: string;
}

const CURATED_EARNINGS: readonly CuratedMeta[] = [
  { ticker: "NVDA", company: "NVIDIA Corporation", sector: "Semiconductors", quarterLabel: "Q4 FY27", daysOffset: 2, consensusEps: "$0.84" },
  { ticker: "AAPL", company: "Apple Inc.", sector: "Consumer Tech", quarterLabel: "Q1 FY27", daysOffset: 4, consensusEps: "$2.36" },
  { ticker: "HOOD", company: "Robinhood Markets, Inc.", sector: "Fintech", quarterLabel: "Q4 2026", daysOffset: 4, consensusEps: "$0.42" },
  { ticker: "MSFT", company: "Microsoft Corporation", sector: "Cloud & AI", quarterLabel: "Q2 FY27", daysOffset: 5, consensusEps: "$3.12" },
  { ticker: "META", company: "Meta Platforms, Inc.", sector: "Social & AI", quarterLabel: "Q4 2026", daysOffset: 8, consensusEps: "$6.74" },
  { ticker: "PLTR", company: "Palantir Technologies Inc.", sector: "Enterprise AI", quarterLabel: "Q4 2026", daysOffset: 11, consensusEps: "$0.11" },
  { ticker: "TSLA", company: "Tesla, Inc.", sector: "Automotive & AI", quarterLabel: "Q4 2026", daysOffset: 0, consensusEps: "$0.76" },
  { ticker: "AMZN", company: "Amazon.com, Inc.", sector: "E-Commerce", quarterLabel: "Q4 2026", daysOffset: -1, consensusEps: "$1.42" },
  { ticker: "COIN", company: "Coinbase Global, Inc.", sector: "Crypto", quarterLabel: "Q4 2026", daysOffset: -1, consensusEps: "$1.88" },
  { ticker: "AMD", company: "Advanced Micro Devices, Inc.", sector: "Semiconductors", quarterLabel: "Q4 2026", daysOffset: -2, consensusEps: "$1.09" },
  { ticker: "GOOGL", company: "Alphabet Inc.", sector: "Cloud & AI", quarterLabel: "Q4 2026", daysOffset: -4, consensusEps: "$2.10" },
  { ticker: "NFLX", company: "Netflix, Inc.", sector: "Streaming", quarterLabel: "Q4 2026", daysOffset: -7, consensusEps: "$4.23" },
];

const CURATED_BY_TICKER = new Map(CURATED_EARNINGS.map((item) => [item.ticker, item]));
const SUPPORTED_TICKERS = new Set(CURATED_EARNINGS.map((item) => item.ticker));

function toDateStr(unixSec: number): string {
  return new Date(unixSec * 1000).toISOString().slice(0, 10);
}

async function fetchFromFinnhub(apiKey: string): Promise<EarningsCalendarItemDTO[] | null> {
  const now = new Date();
  const from = new Date(now.getTime() - 10 * 86_400_000).toISOString().slice(0, 10);
  const to = new Date(now.getTime() + 45 * 86_400_000).toISOString().slice(0, 10);
  const url = `https://finnhub.io/api/v1/calendar/earnings?from=${from}&to=${to}&token=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) return null;

  const data = (await res.json()) as {
    earningsCalendar?: Array<{
      symbol?: string;
      date?: string;
      epsEstimate?: number | null;
      quarter?: number | null;
      year?: number | null;
    }>;
  };

  if (!Array.isArray(data.earningsCalendar)) return null;

  const items: EarningsCalendarItemDTO[] = [];
  for (const row of data.earningsCalendar) {
    const ticker = row.symbol?.toUpperCase();
    if (!ticker || !SUPPORTED_TICKERS.has(ticker) || !row.date) continue;
    const meta = CURATED_BY_TICKER.get(ticker);
    if (!meta) continue;
    const reportTime = Math.floor(Date.parse(`${row.date}T21:00:00Z`) / 1000);
    items.push({
      ticker,
      company: meta.company,
      sector: meta.sector,
      quarterLabel: row.quarter && row.year ? `Q${row.quarter} ${row.year}` : meta.quarterLabel,
      reportDate: row.date,
      reportTime: Number.isFinite(reportTime) ? reportTime : Math.floor(Date.now() / 1000),
      consensusEps:
        typeof row.epsEstimate === "number"
          ? `$${row.epsEstimate.toFixed(2)}`
          : meta.consensusEps,
      dataSource: "finnhub",
      poolAddress: null,
      poolState: null,
    });
  }

  return items.length > 0 ? items : null;
}

async function fetchFromFmp(apiKey: string): Promise<EarningsCalendarItemDTO[] | null> {
  const now = new Date();
  const from = new Date(now.getTime() - 10 * 86_400_000).toISOString().slice(0, 10);
  const to = new Date(now.getTime() + 45 * 86_400_000).toISOString().slice(0, 10);
  const url = `https://financialmodelingprep.com/api/v3/earning_calendar?from=${from}&to=${to}&apikey=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) return null;

  const rows = (await res.json()) as Array<{
    symbol?: string;
    date?: string;
    epsEstimated?: number | null;
  }>;

  if (!Array.isArray(rows)) return null;

  const items: EarningsCalendarItemDTO[] = [];
  for (const row of rows) {
    const ticker = row.symbol?.toUpperCase();
    if (!ticker || !SUPPORTED_TICKERS.has(ticker) || !row.date) continue;
    const meta = CURATED_BY_TICKER.get(ticker);
    if (!meta) continue;
    const reportTime = Math.floor(Date.parse(`${row.date}T21:00:00Z`) / 1000);
    items.push({
      ticker,
      company: meta.company,
      sector: meta.sector,
      quarterLabel: meta.quarterLabel,
      reportDate: row.date,
      reportTime: Number.isFinite(reportTime) ? reportTime : Math.floor(Date.now() / 1000),
      consensusEps:
        typeof row.epsEstimated === "number"
          ? `$${row.epsEstimated.toFixed(2)}`
          : meta.consensusEps,
      dataSource: "fmp",
      poolAddress: null,
      poolState: null,
    });
  }

  return items.length > 0 ? items : null;
}

function buildCuratedFallback(nowSec: number): EarningsCalendarItemDTO[] {
  return CURATED_EARNINGS.map((meta) => {
    const reportTime = nowSec + meta.daysOffset * 86_400;
    return {
      ticker: meta.ticker,
      company: meta.company,
      sector: meta.sector,
      quarterLabel: meta.quarterLabel,
      reportDate: toDateStr(reportTime),
      reportTime,
      consensusEps: meta.consensusEps,
      dataSource: "curated" as const,
      poolAddress: null,
      poolState: null,
    };
  });
}

/**
 * Fetches upcoming tokenized-stock earnings calendar with a 15-minute in-memory cache.
 * Prefers Finnhub (`FINNHUB_API_KEY`), falls back to FMP (`FMP_API_KEY`), then curated dataset.
 * Enriches entries with matching pool address and state from the store.
 */
export async function getEarningsCalendar(options?: {
  forceRefresh?: boolean;
}): Promise<{ items: EarningsCalendarItemDTO[]; source: "finnhub" | "fmp" | "curated" | "unconfigured"; cached: boolean }> {
  const nowMs = Date.now();
  const nowSec = Math.floor(nowMs / 1000);
  const seedEnabled = process.env.KYRO_ENABLE_SEED_DATA === "true";

  let baseItems: EarningsCalendarItemDTO[];
  let cached = false;

  if (!options?.forceRefresh && cachedEarnings && nowMs - cachedEarnings.fetchedAt < CACHE_TTL_MS) {
    baseItems = cachedEarnings.items;
    cached = true;
  } else {
    let fetched: EarningsCalendarItemDTO[] | null = null;
    const finnhubKey = process.env.FINNHUB_API_KEY;
    const fmpKey = process.env.FMP_API_KEY;

    if (finnhubKey) {
      try {
        fetched = await fetchFromFinnhub(finnhubKey);
      } catch {
        fetched = null;
      }
    }

    if (!fetched && fmpKey) {
      try {
        fetched = await fetchFromFmp(fmpKey);
      } catch {
        fetched = null;
      }
    }

    if (fetched) {
      baseItems = fetched;
      cachedEarnings = { fetchedAt: nowMs, items: baseItems };
    } else if (seedEnabled) {
      baseItems = buildCuratedFallback(nowSec);
      cachedEarnings = { fetchedAt: nowMs, items: baseItems };
    } else {
      return { items: [], source: "unconfigured", cached: false };
    }
  }

  // Enrich with live store pool linkage
  const store = await getKyroStore();
  const pools = await store.listPools();
  const poolByTicker = new Map<string, (typeof pools)[number]>();
  for (const pool of pools) {
    const existing = poolByTicker.get(pool.ticker);
    if (!existing || (existing.poolType === "token" && pool.poolType === "standard")) {
      poolByTicker.set(pool.ticker, pool);
    }
  }

  const enriched = baseItems
    .map((item) => {
      const pool = poolByTicker.get(item.ticker);
      return {
        ...item,
        poolAddress: pool?.address ?? null,
        poolState: pool?.state ?? null,
      };
    })
    .sort((a, b) => b.reportTime - a.reportTime);

  // Present upcoming soonest first, followed by recent past reports
  const upcoming = enriched.filter((e) => e.reportTime >= nowSec - 86_400).sort((a, b) => a.reportTime - b.reportTime);
  const past = enriched.filter((e) => e.reportTime < nowSec - 86_400).sort((a, b) => b.reportTime - a.reportTime);

  const source = baseItems[0]?.dataSource ?? "unconfigured";
  return { items: [...upcoming, ...past], source, cached };
}
