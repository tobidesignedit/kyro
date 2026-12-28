import type { EarningsCalendarItemDTO } from "@kyro/shared";
import { getKyroStore } from "./db/store";

export type EarningsFeedStatus = "ok" | "rate-limited" | "error" | "unconfigured";

interface CachedEarnings {
  fetchedAt: number;
  items: EarningsCalendarItemDTO[];
}

interface ProviderBackoffState {
  backoffUntil: number;
  consecutiveErrors: number;
  lastStatus: "ok" | "rate-limited" | "error";
  retryAfterSec: number;
}

const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const BACKOFF_STEPS_MS = [60_000, 120_000, 300_000, 600_000] as const;

let cachedEarnings: CachedEarnings | null = null;
const providerState: Record<"finnhub" | "fmp", ProviderBackoffState> = {
  finnhub: { backoffUntil: 0, consecutiveErrors: 0, lastStatus: "ok", retryAfterSec: 0 },
  fmp: { backoffUntil: 0, consecutiveErrors: 0, lastStatus: "ok", retryAfterSec: 0 },
};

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

function recordProviderSuccess(provider: "finnhub" | "fmp") {
  providerState[provider] = {
    backoffUntil: 0,
    consecutiveErrors: 0,
    lastStatus: "ok",
    retryAfterSec: 0,
  };
}

function recordProviderFailure(
  provider: "finnhub" | "fmp",
  kind: "rate-limited" | "error",
  retryAfterHeader?: string | null
) {
  const prev = providerState[provider];
  const nextErrors = prev.consecutiveErrors + 1;
  const fallbackMs =
    BACKOFF_STEPS_MS[Math.min(nextErrors - 1, BACKOFF_STEPS_MS.length - 1)];

  let delayMs: number = fallbackMs;
  if (kind === "rate-limited" && retryAfterHeader) {
    const parsedSec = Number(retryAfterHeader.trim());
    if (Number.isFinite(parsedSec) && parsedSec > 0) {
      delayMs = Math.min(Math.max(parsedSec * 1000, 15_000), 600_000);
    }
  }

  providerState[provider] = {
    backoffUntil: Date.now() + delayMs,
    consecutiveErrors: nextErrors,
    lastStatus: kind,
    retryAfterSec: Math.ceil(delayMs / 1000),
  };
}

function dedupeByTicker(
  items: EarningsCalendarItemDTO[],
  nowSec: number
): EarningsCalendarItemDTO[] {
  const best = new Map<string, EarningsCalendarItemDTO>();
  const horizon = nowSec - 86_400;

  for (const item of items) {
    const existing = best.get(item.ticker);
    if (!existing) {
      best.set(item.ticker, item);
      continue;
    }

    const itemUpcoming = item.reportTime >= horizon;
    const existingUpcoming = existing.reportTime >= horizon;

    if (itemUpcoming && !existingUpcoming) {
      best.set(item.ticker, item);
      continue;
    }
    if (!itemUpcoming && existingUpcoming) continue;

    // Both upcoming or both past: prefer closer upcoming (or newer past), then non-TBD consensus
    if (itemUpcoming && item.reportTime < existing.reportTime) {
      best.set(item.ticker, item);
    } else if (!itemUpcoming && item.reportTime > existing.reportTime) {
      best.set(item.ticker, item);
    } else if (
      item.reportTime === existing.reportTime &&
      existing.consensusEps === "TBD" &&
      item.consensusEps !== "TBD"
    ) {
      best.set(item.ticker, item);
    }
  }

  return [...best.values()];
}

async function fetchFromFinnhub(
  apiKey: string,
  nowMs: number
): Promise<{ items: EarningsCalendarItemDTO[] | null; status: "ok" | "rate-limited" | "error" }> {
  const st = providerState.finnhub;
  if (st.backoffUntil > nowMs) {
    return { items: null, status: st.lastStatus === "rate-limited" ? "rate-limited" : "error" };
  }

  const from = new Date(nowMs - 10 * 86_400_000).toISOString().slice(0, 10);
  const to = new Date(nowMs + 45 * 86_400_000).toISOString().slice(0, 10);
  const url = `https://finnhub.io/api/v1/calendar/earnings?from=${from}&to=${to}&token=${encodeURIComponent(apiKey)}`;

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (res.status === 429) {
      recordProviderFailure("finnhub", "rate-limited", res.headers.get("retry-after"));
      return { items: null, status: "rate-limited" };
    }
    if (!res.ok) {
      recordProviderFailure("finnhub", "error");
      return { items: null, status: "error" };
    }

    const data = (await res.json()) as {
      earningsCalendar?: Array<{
        symbol?: string;
        date?: string;
        epsEstimate?: number | null;
        quarter?: number | null;
        year?: number | null;
      }>;
    };

    if (!Array.isArray(data.earningsCalendar)) {
      recordProviderFailure("finnhub", "error");
      return { items: null, status: "error" };
    }

    recordProviderSuccess("finnhub");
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
        reportTime: Number.isFinite(reportTime) ? reportTime : Math.floor(nowMs / 1000),
        consensusEps: typeof row.epsEstimate === "number" ? `$${row.epsEstimate.toFixed(2)}` : "TBD",
        dataSource: "finnhub",
        poolAddress: null,
        poolState: null,
      });
    }

    return { items: dedupeByTicker(items, Math.floor(nowMs / 1000)), status: "ok" };
  } catch {
    recordProviderFailure("finnhub", "error");
    return { items: null, status: "error" };
  }
}

async function fetchFromFmp(
  apiKey: string,
  nowMs: number
): Promise<{ items: EarningsCalendarItemDTO[] | null; status: "ok" | "rate-limited" | "error" }> {
  const st = providerState.fmp;
  if (st.backoffUntil > nowMs) {
    return { items: null, status: st.lastStatus === "rate-limited" ? "rate-limited" : "error" };
  }

  const from = new Date(nowMs - 10 * 86_400_000).toISOString().slice(0, 10);
  const to = new Date(nowMs + 45 * 86_400_000).toISOString().slice(0, 10);
  const url = `https://financialmodelingprep.com/api/v3/earning_calendar?from=${from}&to=${to}&apikey=${encodeURIComponent(apiKey)}`;

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (res.status === 429) {
      recordProviderFailure("fmp", "rate-limited", res.headers.get("retry-after"));
      return { items: null, status: "rate-limited" };
    }
    if (!res.ok) {
      recordProviderFailure("fmp", "error");
      return { items: null, status: "error" };
    }

    const rows = (await res.json()) as Array<{
      symbol?: string;
      date?: string;
      epsEstimated?: number | null;
    }>;

    if (!Array.isArray(rows)) {
      recordProviderFailure("fmp", "error");
      return { items: null, status: "error" };
    }

    recordProviderSuccess("fmp");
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
        reportTime: Number.isFinite(reportTime) ? reportTime : Math.floor(nowMs / 1000),
        consensusEps: typeof row.epsEstimated === "number" ? `$${row.epsEstimated.toFixed(2)}` : "TBD",
        dataSource: "fmp",
        poolAddress: null,
        poolState: null,
      });
    }

    return { items: dedupeByTicker(items, Math.floor(nowMs / 1000)), status: "ok" };
  } catch {
    recordProviderFailure("fmp", "error");
    return { items: null, status: "error" };
  }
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
 * Fetches upcoming tokenized-stock earnings calendar with a 15-minute in-memory cache
 * and per-provider exponential backoff on HTTP 429 / 5xx responses.
 * Prefers Finnhub (`FINNHUB_API_KEY`), falls back to FMP (`FMP_API_KEY`).
 * Never scrapes or fabricates EPS estimates when unconfigured.
 */
export async function getEarningsCalendar(options?: {
  forceRefresh?: boolean;
}): Promise<{
  items: EarningsCalendarItemDTO[];
  source: "finnhub" | "fmp" | "curated" | "unconfigured";
  status: EarningsFeedStatus;
  cached: boolean;
  retryAfterSec?: number;
}> {
  const nowMs = Date.now();
  const nowSec = Math.floor(nowMs / 1000);
  const seedEnabled = process.env.KYRO_ENABLE_SEED_DATA === "true";
  const finnhubKey = process.env.FINNHUB_API_KEY?.trim() || "";
  const fmpKey = process.env.FMP_API_KEY?.trim() || "";

  let baseItems: EarningsCalendarItemDTO[];
  let cached = false;
  let feedStatus: EarningsFeedStatus = "ok";
  let retryAfterSec: number | undefined;

  if (!options?.forceRefresh && cachedEarnings && nowMs - cachedEarnings.fetchedAt < CACHE_TTL_MS) {
    baseItems = cachedEarnings.items;
    cached = true;
    feedStatus = "ok";
  } else if (!finnhubKey && !fmpKey) {
    if (seedEnabled) {
      baseItems = buildCuratedFallback(nowSec);
      cachedEarnings = { fetchedAt: nowMs, items: baseItems };
      feedStatus = "ok";
    } else {
      return { items: [], source: "unconfigured", status: "unconfigured", cached: false };
    }
  } else {
    let fetched: EarningsCalendarItemDTO[] | null = null;
    let lastErrorStatus: "rate-limited" | "error" | null = null;
    let lastRetryAfter: number | undefined;

    if (finnhubKey) {
      const res = await fetchFromFinnhub(finnhubKey, nowMs);
      if (res.items !== null) {
        fetched = res.items;
      } else {
        lastErrorStatus = res.status === "rate-limited" ? "rate-limited" : "error";
        lastRetryAfter = providerState.finnhub.retryAfterSec || undefined;
      }
    }

    if (fetched === null && fmpKey) {
      const res = await fetchFromFmp(fmpKey, nowMs);
      if (res.items !== null) {
        fetched = res.items;
      } else {
        if (res.status === "rate-limited" || lastErrorStatus === null) {
          lastErrorStatus = res.status === "rate-limited" ? "rate-limited" : "error";
        }
        lastRetryAfter =
          lastRetryAfter !== undefined && providerState.fmp.retryAfterSec
            ? Math.min(lastRetryAfter, providerState.fmp.retryAfterSec)
            : providerState.fmp.retryAfterSec || lastRetryAfter;
      }
    }

    if (fetched !== null) {
      baseItems = fetched;
      cachedEarnings = { fetchedAt: nowMs, items: baseItems };
      feedStatus = "ok";
    } else if (cachedEarnings) {
      // Serve stale cached live data during temporary rate-limit/outage backoff
      baseItems = cachedEarnings.items;
      cached = true;
      feedStatus = lastErrorStatus ?? "error";
      retryAfterSec = lastRetryAfter;
    } else if (seedEnabled) {
      baseItems = buildCuratedFallback(nowSec);
      cachedEarnings = { fetchedAt: nowMs, items: baseItems };
      feedStatus = lastErrorStatus ?? "error";
      retryAfterSec = lastRetryAfter;
    } else {
      return {
        items: [],
        source: "unconfigured",
        status: lastErrorStatus ?? "error",
        cached: false,
        ...(lastRetryAfter ? { retryAfterSec: lastRetryAfter } : {}),
      };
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

  const enriched = baseItems.map((item) => {
    const pool = poolByTicker.get(item.ticker);
    return {
      ...item,
      poolAddress: pool?.address ?? null,
      poolState: pool?.state ?? null,
    };
  });

  // Present upcoming soonest first, followed by recent past reports
  const upcoming = enriched
    .filter((e) => e.reportTime >= nowSec - 86_400)
    .sort((a, b) => a.reportTime - b.reportTime);
  const past = enriched
    .filter((e) => e.reportTime < nowSec - 86_400)
    .sort((a, b) => b.reportTime - a.reportTime);

  const source =
    baseItems[0]?.dataSource ??
    (finnhubKey ? "finnhub" : fmpKey ? "fmp" : "unconfigured");

  return {
    items: [...upcoming, ...past],
    source,
    status: feedStatus,
    cached,
    ...(retryAfterSec ? { retryAfterSec } : {}),
  };
}
