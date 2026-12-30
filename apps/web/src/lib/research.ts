import {
  normalizeLastFourQuarters,
  type EarningsHistoryInput,
  type EarningsQuarter,
} from "@kyro/shared";

type Provider = "finnhub" | "fmp";
type FeedStatus = "ok" | "unconfigured" | "rate-limited" | "error";

interface CachedHistory {
  fetchedAt: number;
  status: FeedStatus;
  provider: Provider | null;
  quarters: EarningsQuarter[];
}

interface CachedThesis {
  generatedAt: number;
  beatCase: string;
  missCase: string;
}

const HISTORY_TTL_MS = 24 * 60 * 60 * 1000;
const THESIS_TTL_MS = 24 * 60 * 60 * 1000;
const historyCache = new Map<string, CachedHistory>();
const thesisCache = new Map<string, CachedThesis>();

function finiteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object"
    ? (value as Record<string, unknown>)
    : null;
}

function normalizeProviderRows(rows: unknown[]): EarningsQuarter[] {
  const inputs: EarningsHistoryInput[] = [];
  for (const value of rows) {
    const row = asRecord(value);
    if (!row) continue;
    const period =
      typeof row.period === "string"
        ? row.period
        : typeof row.date === "string"
          ? row.date
          : typeof row.fiscalDateEnding === "string"
            ? row.fiscalDateEnding
            : null;
    inputs.push({
      period,
      actual: finiteNumber(row.actual ?? row.eps),
      estimate: finiteNumber(row.estimate ?? row.epsEstimated),
      year: finiteNumber(row.year),
      quarter: finiteNumber(row.quarter),
    });
  }
  return normalizeLastFourQuarters(inputs);
}

async function fetchProviderHistory(
  ticker: string,
  provider: Provider,
  apiKey: string
): Promise<{ quarters: EarningsQuarter[]; status: FeedStatus }> {
  const url =
    provider === "finnhub"
      ? `https://finnhub.io/api/v1/stock/earnings?symbol=${encodeURIComponent(ticker)}&token=${encodeURIComponent(apiKey)}`
      : `https://financialmodelingprep.com/api/v3/historical/earning_calendar/${encodeURIComponent(ticker)}?limit=8&apikey=${encodeURIComponent(apiKey)}`;

  try {
    const response = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
    });
    if (response.status === 429) return { quarters: [], status: "rate-limited" };
    if (!response.ok) return { quarters: [], status: "error" };
    const payload: unknown = await response.json();
    const rows = Array.isArray(payload)
      ? payload
      : Array.isArray(asRecord(payload)?.data)
        ? (asRecord(payload)?.data as unknown[])
        : [];
    const quarters = normalizeProviderRows(rows);
    return { quarters, status: quarters.length > 0 ? "ok" : "error" };
  } catch {
    return { quarters: [], status: "error" };
  }
}

export async function getEarningsHistory(ticker: string): Promise<CachedHistory> {
  const now = Date.now();
  const cached = historyCache.get(ticker);
  if (cached && now - cached.fetchedAt < HISTORY_TTL_MS) return cached;

  const finnhubKey = process.env.FINNHUB_API_KEY?.trim() || "";
  const fmpKey = process.env.FMP_API_KEY?.trim() || "";
  if (!finnhubKey && !fmpKey) {
    return {
      fetchedAt: now,
      status: "unconfigured",
      provider: null,
      quarters: [],
    };
  }

  let lastStatus: FeedStatus = "error";
  for (const [provider, apiKey] of [
    ["finnhub", finnhubKey],
    ["fmp", fmpKey],
  ] as const) {
    if (!apiKey) continue;
    const result = await fetchProviderHistory(ticker, provider, apiKey);
    if (result.status === "ok") {
      const value = { fetchedAt: now, status: "ok" as const, provider, quarters: result.quarters };
      historyCache.set(ticker, value);
      return value;
    }
    lastStatus = result.status;
  }

  return {
    fetchedAt: now,
    status: lastStatus,
    provider: null,
    quarters: [],
  };
}

async function generateThesis(input: {
  ticker: string;
  company: string;
  reportDate: string;
  consensusEps: string;
  actualEps: string | null;
  quarters: EarningsQuarter[];
}): Promise<{ thesis: CachedThesis | null; status: "ok" | "unconfigured" | "unavailable" | "error" }> {
  const apiKey = process.env.KYRO_AI_API_KEY?.trim() || "";
  if (!apiKey) return { thesis: null, status: "unconfigured" };
  if (input.quarters.length === 0) return { thesis: null, status: "unavailable" };

  const cacheKey = `${input.ticker}:${input.reportDate}`;
  const cached = thesisCache.get(cacheKey);
  const now = Date.now();
  if (cached && now - cached.generatedAt < THESIS_TTL_MS) {
    return { thesis: cached, status: "ok" };
  }

  const baseUrl =
    process.env.KYRO_AI_BASE_URL?.trim() || "https://api.openai.com/v1";
  let endpoint: URL;
  try {
    endpoint = new URL(`${baseUrl.replace(/\/+$/, "")}/chat/completions`);
    if (endpoint.protocol !== "https:" && endpoint.hostname !== "localhost") {
      return { thesis: null, status: "error" };
    }
  } catch {
    return { thesis: null, status: "error" };
  }

  const model = process.env.KYRO_AI_MODEL?.trim() || "gpt-4o-mini";
  const evidence = {
    ticker: input.ticker,
    company: input.company,
    reportDate: input.reportDate,
    poolConsensusEps: input.consensusEps,
    poolActualEps: input.actualEps,
    pastFourReportedQuarters: input.quarters,
  };

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      cache: "no-store",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: 500,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "Use only the supplied EPS/report data. Do not add market, company, price, or causal claims. Return JSON with string fields beatCase and missCase. Keep each case concise and conditional; explicitly note when the evidence is limited. This is informational, not financial advice.",
          },
          { role: "user", content: JSON.stringify(evidence) },
        ],
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) return { thesis: null, status: "error" };
    const payload = asRecord(await response.json());
    const choices = payload?.choices;
    const message = Array.isArray(choices) ? asRecord(choices[0]) : null;
    const content = asRecord(message?.message)?.content;
    if (typeof content !== "string") return { thesis: null, status: "error" };
    const parsed = asRecord(JSON.parse(content));
    const beatCase = parsed?.beatCase;
    const missCase = parsed?.missCase;
    if (
      typeof beatCase !== "string" ||
      typeof missCase !== "string" ||
      !beatCase.trim() ||
      !missCase.trim()
    ) {
      return { thesis: null, status: "error" };
    }
    const thesis = {
      generatedAt: now,
      beatCase: beatCase.trim().slice(0, 1200),
      missCase: missCase.trim().slice(0, 1200),
    };
    thesisCache.set(cacheKey, thesis);
    return { thesis, status: "ok" };
  } catch {
    return { thesis: null, status: "error" };
  }
}

export async function getPoolResearch(input: {
  ticker: string;
  company: string;
  reportDate: string;
  consensusEps: string;
  actualEps: string | null;
  dataSource: string;
}) {
  const history = await getEarningsHistory(input.ticker);
  const generated =
    history.status === "unconfigured"
      ? { thesis: null, status: "unconfigured" as const }
      : await generateThesis({
          ...input,
          quarters: history.quarters,
        });
  return {
    asOf: new Date().toISOString(),
    report: {
      date: input.reportDate,
      expectedEps: input.consensusEps,
      actualEps: input.actualEps,
      settlementRule:
        "Reported EPS strictly above consensus = Beat; equal to or below consensus = Miss.",
      source: input.dataSource,
    },
    history: history.quarters.map((quarter) => ({
      period: quarter.period,
      expected: quarter.estimate,
      actual: quarter.actual,
      outcome: quarter.outcome,
    })),
    historyStatus: history.status,
    provider: history.provider,
    thesis: generated.thesis,
    thesisStatus: generated.status,
  };
}
