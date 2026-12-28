"use client";

import React, { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import type { PoolDTO, SyncResultDTO } from "@kyro/shared";
import { clsx } from "clsx";
import { RefreshCw, Search } from "lucide-react";
import { BetSlipDialog } from "@/components/pools/BetSlipDialog";
import { PoolCard } from "@/components/pools/PoolCard";
import { PoolCardSkeleton } from "@/components/ui/Skeleton";
import { useKyroAuth } from "@/lib/web3/auth-context";

type FilterKey = "all" | "week" | "token" | "tech" | "early";

const FILTERS: Array<{ key: FilterKey; label: string }> = [
  { key: "all", label: "All" },
  { key: "week", label: "This week" },
  { key: "token", label: "Token-only" },
  { key: "tech", label: "Tech" },
  { key: "early", label: "Early access" },
];

const TECH_SECTORS = new Set([
  "Semiconductors",
  "Consumer Tech",
  "Cloud & AI",
  "Social & AI",
  "Enterprise AI",
  "Automotive & AI",
]);

function PoolsContent() {
  const searchParams = useSearchParams();
  const initialFilter: FilterKey =
    searchParams.get("type") === "token"
      ? "token"
      : searchParams.get("early") === "true"
        ? "early"
        : "all";

  const { mode, tierProfile, notify, refreshUser } = useKyroAuth();
  const [filter, setFilter] = useState<FilterKey>(initialFilter);
  const [search, setSearch] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [lastSyncMode, setLastSyncMode] = useState<"live" | "preview" | null>(null);
  const [selectedPool, setSelectedPool] = useState<{
    pool: PoolDTO;
    side: "beat" | "miss";
  } | null>(null);

  const poolsQuery = useQuery({
    queryKey: ["pools-catalog", tierProfile?.effectiveTier ?? 1],
    queryFn: async () => {
      const tier = tierProfile?.effectiveTier ?? 1;
      const res = await fetch(`/api/pools?tier=${tier}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load earnings pools");
      return (await res.json()) as {
        pools: PoolDTO[];
        total: number;
        storageMode: string;
        updatedAt: number;
      };
    },
  });

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/sync", { method: "POST" });
      if (res.ok) {
        const result = (await res.json()) as SyncResultDTO;
        setLastSyncMode(result.mode);
        notify(
          result.mode === "live"
            ? `Synced live (${result.eventsProcessed} events processed).`
            : "Preview data refreshed.",
          "info"
        );
      }
      await poolsQuery.refetch();
      await refreshUser();
    } catch {
      notify("Unable to reach sync endpoint.", "error");
    } finally {
      setSyncing(false);
    }
  };

  const filteredPools = useMemo(() => {
    const nowSec = Math.floor(Date.now() / 1000);
    const weekAhead = nowSec + 7 * 86_400;
    const needle = search.trim().toLowerCase();

    return (poolsQuery.data?.pools ?? []).filter((pool) => {
      if (needle) {
        const hay = `${pool.ticker} ${pool.company} ${pool.sector} ${pool.quarterLabel}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }

      if (filter === "token") return pool.poolType === "token";
      if (filter === "early") return Boolean(pool.earlyAccessLabel);
      if (filter === "tech") return TECH_SECTORS.has(pool.sector);
      if (filter === "week") {
        return pool.reportTime >= nowSec - 86_400 && pool.reportTime <= weekAhead;
      }
      return pool.state !== "Settled" && pool.state !== "Cancelled";
    });
  }, [poolsQuery.data?.pools, filter, search]);

  const effectiveMode = lastSyncMode ?? mode;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[28px] font-bold leading-tight tracking-[-0.02em] text-[#F3F6F9]">
              Open Pools
            </h1>
            <span
              className={clsx(
                "kyro-chip",
                effectiveMode === "live"
                  ? "border-[rgba(0,200,5,0.32)] bg-[rgba(0,200,5,0.12)] text-[#00C805]"
                  : "border-[rgba(245,158,11,0.32)] bg-[rgba(245,158,11,0.12)] text-[#F59E0B]"
              )}
            >
              <span
                aria-hidden="true"
                className={clsx(
                  "h-1.5 w-1.5 rounded-full",
                  effectiveMode === "live" ? "bg-[#00C805]" : "bg-[#F59E0B]"
                )}
              />
              {effectiveMode === "live" ? "Synced live" : "Preview data"}
            </span>
          </div>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Parimutuel earnings pools locked 30 minutes before scheduled reports.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleSync()}
          disabled={syncing}
          className="kyro-btn-secondary"
        >
          <RefreshCw
            className={clsx("h-4 w-4", syncing && "opacity-60")}
            aria-hidden="true"
          />
          <span>{syncing ? "Syncing..." : "Refresh"}</span>
        </button>
      </div>

      {/* Search + filter chips */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative w-full md:max-w-xs">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A899E]"
            aria-hidden="true"
          />
          <label htmlFor="pools-search" className="sr-only">
            Search tickers or companies
          </label>
          <input
            id="pools-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search NVDA, Apple, Fintech..."
            className="min-h-[44px] w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#0F1318] pl-9 pr-3 text-sm text-[#F3F6F9] placeholder-[#7A899E] focus:border-[#00C805] focus:outline-none"
          />
        </div>

        <div
          role="group"
          aria-label="Filter earnings pools"
          className="flex flex-wrap items-center gap-2"
        >
          {FILTERS.map((item) => {
            const active = filter === item.key;
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(item.key)}
                className={clsx(
                  "min-h-[38px] rounded-full border px-3.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#00C805]",
                  active
                    ? "border-[rgba(0,200,5,0.45)] bg-[rgba(0,200,5,0.14)] text-[#00C805]"
                    : "border-[rgba(255,255,255,0.08)] bg-[#151B22] text-[#94A3B8] hover:border-[rgba(255,255,255,0.14)] hover:text-[#F3F6F9]"
                )}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Results grid */}
      {poolsQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <PoolCardSkeleton key={i} />
          ))}
        </div>
      ) : poolsQuery.isError ? (
        <div className="kyro-card p-6 text-center">
          <p className="text-sm font-semibold text-[#F3F6F9]">
            Unable to load earnings pools
          </p>
          <p className="mt-1 text-[13px] text-[#94A3B8]">
            Try refreshing to reconnect with the indexer.
          </p>
          <button
            type="button"
            onClick={() => void poolsQuery.refetch()}
            className="kyro-btn-secondary mt-4"
          >
            Retry
          </button>
        </div>
      ) : filteredPools.length === 0 ? (
        <div className="kyro-card p-8 text-center">
          <p className="text-base font-semibold text-[#F3F6F9]">
            No pools match this filter
          </p>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Clear your search or switch back to All pools to view open markets.
          </p>
          <button
            type="button"
            onClick={() => {
              setFilter("all");
              setSearch("");
            }}
            className="kyro-btn-secondary mt-4"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredPools.map((pool) => (
            <PoolCard
              key={pool.address}
              pool={pool}
              onSelectBet={(p, side) => setSelectedPool({ pool: p, side })}
            />
          ))}
        </div>
      )}

      <BetSlipDialog
        pool={selectedPool?.pool ?? null}
        initialSide={selectedPool?.side ?? "beat"}
        open={Boolean(selectedPool)}
        onClose={() => setSelectedPool(null)}
        onSuccess={() => {
          void poolsQuery.refetch();
          void refreshUser();
        }}
      />
    </div>
  );
}

export default function PoolsPage() {
  return (
    <Suspense
      fallback={
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <PoolCardSkeleton key={i} />
          ))}
        </div>
      }
    >
      <PoolsContent />
    </Suspense>
  );
}
