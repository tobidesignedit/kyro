"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import type { PoolDTO, PoolState, SyncResultDTO } from "@kyro/shared";
import { clsx } from "clsx";
import { RefreshCw, Search, SlidersHorizontal, X } from "lucide-react";
import { BetSlipDialog } from "@/components/pools/BetSlipDialog";
import { PoolCard } from "@/components/pools/PoolCard";
import { PoolCardSkeleton } from "@/components/ui/Skeleton";
import { RULES_REVIEWED_AT } from "@/lib/pools/format";
import { useKyroAuth } from "@/lib/web3/auth-context";

type PrimaryFilterKey = "all" | "open" | "kyro";
type ExtraQuickFilter = "week" | "tech" | "early";
type StatusFilterKey = "any" | PoolState;
type SortKey = "closing" | "largest" | "traders" | "beat_payout" | "miss_payout";

const PRIMARY_FILTERS: Array<{ key: PrimaryFilterKey; label: string }> = [
  { key: "all", label: "All" },
  { key: "open", label: "Open" },
  { key: "kyro", label: "$KYRO" },
];

const EXTRA_QUICK_FILTERS: Array<{ key: ExtraQuickFilter; label: string }> = [
  { key: "week", label: "This week" },
  { key: "tech", label: "Tech" },
  { key: "early", label: "Early access" },
];

const SORT_OPTIONS: Array<{ value: SortKey; label: string }> = [
  { value: "closing", label: "Sort: Closing soon" },
  { value: "largest", label: "Sort: Largest pool" },
  { value: "traders", label: "Sort: Most traders" },
  { value: "beat_payout", label: "Sort: Highest Beat est." },
  { value: "miss_payout", label: "Sort: Highest Miss est." },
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
  const initialPrimary: PrimaryFilterKey =
    searchParams.get("type") === "token"
      ? "kyro"
      : searchParams.get("status") === "Open"
        ? "open"
        : "all";
  const initialQuick: ExtraQuickFilter[] =
    searchParams.get("early") === "true" ? ["early"] : [];

  const { mode, tierProfile, notify, refreshUser } = useKyroAuth();
  const [primaryFilter, setPrimaryFilter] = useState<PrimaryFilterKey>(initialPrimary);
  const [quickFilters, setQuickFilters] = useState<ExtraQuickFilter[]>(initialQuick);
  const [statusFilter, setStatusFilter] = useState<StatusFilterKey>("any");
  const [sortBy, setSortBy] = useState<SortKey>("closing");
  const [search, setSearch] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncMode, setLastSyncMode] = useState<"live" | "preview" | null>(null);
  const [selectedPool, setSelectedPool] = useState<{
    pool: PoolDTO;
    side: "beat" | "miss";
  } | null>(null);

  const filtersRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!filtersOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (filtersRef.current && !filtersRef.current.contains(e.target as Node)) {
        setFiltersOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setFiltersOpen(false);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [filtersOpen]);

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

  const toggleQuickFilter = (key: ExtraQuickFilter) => {
    setQuickFilters((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const extraFilterCount =
    quickFilters.length + (statusFilter !== "any" ? 1 : 0);

  const resetAllFilters = () => {
    setPrimaryFilter("all");
    setQuickFilters([]);
    setStatusFilter("any");
    setSearch("");
    setSortBy("closing");
  };

  const allPools = poolsQuery.data?.pools ?? [];

  const filteredPools = useMemo(() => {
    const nowSec = Math.floor(Date.now() / 1000);
    const weekAhead = nowSec + 7 * 86_400;
    const needle = search.trim().toLowerCase();

    const list = allPools.filter((pool) => {
      if (needle) {
        const hay = `${pool.ticker} ${pool.poolType === "token" ? "$kyro" : "usdc"} ${pool.company} ${pool.sector} ${pool.quarterLabel}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }

      if (primaryFilter === "open" && pool.state !== "Open") return false;
      if (primaryFilter === "kyro" && pool.poolType !== "token") return false;

      if (statusFilter !== "any" && pool.state !== statusFilter) return false;
      if (quickFilters.includes("tech") && !TECH_SECTORS.has(pool.sector)) {
        return false;
      }
      if (quickFilters.includes("early") && !pool.earlyAccessLabel) {
        return false;
      }
      if (quickFilters.includes("week")) {
        if (!(pool.reportTime >= nowSec - 86_400 && pool.reportTime <= weekAhead)) {
          return false;
        }
      }

      return true;
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortBy === "largest") return b.totalPool - a.totalPool;
      if (sortBy === "traders") return b.bettorCount - a.bettorCount;
      if (sortBy === "beat_payout") {
        return b.quotes.beatPayoutPerUnit - a.quotes.beatPayoutPerUnit;
      }
      if (sortBy === "miss_payout") {
        return b.quotes.missPayoutPerUnit - a.quotes.missPayoutPerUnit;
      }
      // Closing soon: Open pools first ordered by earliest lockTime
      const aOpen = a.state === "Open" ? 0 : 1;
      const bOpen = b.state === "Open" ? 0 : 1;
      if (aOpen !== bOpen) return aOpen - bOpen;
      return a.lockTime - b.lockTime;
    });
    return sorted;
  }, [allPools, primaryFilter, quickFilters, statusFilter, search, sortBy]);

  const effectiveMode = lastSyncMode ?? mode;
  const hasActiveFilters =
    primaryFilter !== "all" || extraFilterCount > 0 || search.trim().length > 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[28px] font-bold leading-tight tracking-[-0.02em] text-[#F3F6F9]">
              Markets
            </h1>
            <Link
              href="/trust#status"
              className={clsx(
                "kyro-chip",
                effectiveMode === "live"
                  ? "border-[rgba(96,194,240,0.34)] bg-[rgba(96,194,240,0.12)] text-[#7DD3FC]"
                  : "border-[rgba(240,178,74,0.36)] bg-[rgba(240,178,74,0.12)] text-[#F4C46B]"
              )}
            >
              <span
                aria-hidden="true"
                className={clsx(
                  "h-1.5 w-1.5 rounded-full",
                  effectiveMode === "live" ? "bg-[#7DD3FC]" : "bg-[#F4C46B]"
                )}
              />
              {effectiveMode === "live" ? "Synced live · Devnet" : "Preview · Test data"}
            </Link>
          </div>
          <p className="mt-1 text-[15px] text-[#A5B4C8]">
            Parimutuel earnings pools locked 30 minutes before scheduled reports.{" "}
            <Link
              href="/docs#eps-sources"
              className="text-sm font-medium text-[#F3F6F9] underline decoration-white/25 underline-offset-2 hover:text-white"
            >
              Settlement rules ({RULES_REVIEWED_AT})
            </Link>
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

      {/* Sticky search / sort / filter toolbar */}
      <div className="sticky top-16 z-30 -mx-4 border-y border-[rgba(255,255,255,0.08)] bg-[#080A0D]/95 px-4 py-3 backdrop-blur-md md:-mx-6 md:px-6 lg:-mx-8 lg:px-8">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Primary inline pills (ONLY All, Open, $KYRO) + Filters popover */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 lg:overflow-visible lg:pb-0">
            <div
              role="group"
              aria-label="Primary market filters"
              className="flex shrink-0 items-center gap-2"
            >
              {PRIMARY_FILTERS.map((item) => {
                const active = primaryFilter === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setPrimaryFilter(item.key)}
                    className={clsx(
                      "inline-flex min-h-[44px] shrink-0 items-center rounded-[8px] border px-4 text-sm font-semibold whitespace-nowrap transition-colors",
                      active
                        ? "border-transparent bg-[#F3F6F9] text-[#080A0D]"
                        : "border-[rgba(255,255,255,0.14)] bg-[#151B22] text-[#A5B4C8] hover:border-[rgba(255,255,255,0.24)] hover:text-[#F3F6F9]"
                    )}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {/* Filters popover trigger */}
            <div ref={filtersRef} className="relative shrink-0">
              <button
                type="button"
                aria-expanded={filtersOpen}
                aria-controls="kyro-filters-popover"
                onClick={() => setFiltersOpen((prev) => !prev)}
                className={clsx(
                  "inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-[8px] border px-4 text-sm font-semibold whitespace-nowrap transition-colors",
                  extraFilterCount > 0 || filtersOpen
                    ? "border-[rgba(96,194,240,0.45)] bg-[rgba(96,194,240,0.14)] text-[#7DD3FC]"
                    : "border-[rgba(255,255,255,0.14)] bg-[#151B22] text-[#E2E8F0] hover:border-[rgba(255,255,255,0.24)]"
                )}
              >
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                <span>
                  Filters{extraFilterCount > 0 ? ` (${extraFilterCount})` : ""}
                </span>
              </button>

              {filtersOpen ? (
                <div
                  id="kyro-filters-popover"
                  role="region"
                  aria-label="Additional filters"
                  className="kyro-popover-panel fixed inset-x-4 top-[13.5rem] z-50 space-y-4 p-4 sm:absolute sm:inset-x-auto sm:left-0 sm:top-[calc(100%+8px)] sm:w-80"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-[#F3F6F9]">
                      More filters
                    </span>
                    <button
                      type="button"
                      aria-label="Close filters"
                      onClick={() => setFiltersOpen(false)}
                      className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-[8px] text-[#A5B4C8] hover:bg-[#151B22] hover:text-[#F3F6F9]"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-[0.04em] text-[#8A9AB0]">
                      Categories &amp; timing
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {EXTRA_QUICK_FILTERS.map((item) => {
                        const active = quickFilters.includes(item.key);
                        return (
                          <button
                            key={item.key}
                            type="button"
                            aria-pressed={active}
                            onClick={() => toggleQuickFilter(item.key)}
                            className={clsx(
                              "inline-flex min-h-[44px] items-center rounded-[8px] border px-3.5 text-xs font-semibold transition-colors",
                              active
                                ? "border-[rgba(96,194,240,0.45)] bg-[rgba(96,194,240,0.16)] text-[#7DD3FC]"
                                : "border-[rgba(255,255,255,0.14)] bg-[#151B22] text-[#A5B4C8] hover:text-[#F3F6F9]"
                            )}
                          >
                            {item.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="pools-status-filter"
                      className="block text-xs font-semibold uppercase tracking-[0.04em] text-[#8A9AB0]"
                    >
                      Pool status
                    </label>
                    <select
                      id="pools-status-filter"
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value as StatusFilterKey)}
                      className="min-h-[44px] w-full rounded-[10px] border border-[rgba(255,255,255,0.16)] bg-[#0F1318] px-3 text-sm text-[#F3F6F9]"
                    >
                      <option value="any">Any status</option>
                      <option value="Open">Open</option>
                      <option value="Locked">Locked</option>
                      <option value="Resolving">Resolving (dispute window)</option>
                      <option value="Settled">Settled</option>
                      <option value="Cancelled">Cancelled / Refunded</option>
                    </select>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-[rgba(255,255,255,0.08)] pt-3">
                    <button
                      type="button"
                      onClick={() => {
                        setQuickFilters([]);
                        setStatusFilter("any");
                      }}
                      className="min-h-[44px] px-2 text-xs font-semibold text-[#A5B4C8] hover:text-[#F3F6F9]"
                    >
                      Clear extra
                    </button>
                    <button
                      type="button"
                      onClick={() => setFiltersOpen(false)}
                      className="kyro-btn-primary px-4 text-sm"
                    >
                      Apply
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          {/* Search + Sort */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative w-full sm:w-56">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8A9AB0]"
                aria-hidden="true"
              />
              <label htmlFor="pools-search" className="sr-only">
                Search tickers, currency, or companies
              </label>
              <input
                id="pools-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search NVDA, $KYRO..."
                className="min-h-[44px] w-full rounded-[10px] border border-[rgba(255,255,255,0.16)] bg-[#0F1318] pl-9 pr-3 text-sm text-[#F3F6F9] placeholder-[#8A9AB0]"
              />
            </div>

            <div className="w-full sm:w-48">
              <label htmlFor="pools-sort" className="sr-only">
                Sort markets
              </label>
              <select
                id="pools-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="min-h-[44px] w-full rounded-[10px] border border-[rgba(255,255,255,0.16)] bg-[#0F1318] px-3 text-sm font-medium text-[#F3F6F9]"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Result count bar */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#A5B4C8]">
          <p className="tabular-nums">
            Showing{" "}
            <span className="font-mono font-semibold text-[#F3F6F9]">
              {filteredPools.length}
            </span>{" "}
            of{" "}
            <span className="font-mono font-semibold text-[#F3F6F9]">
              {allPools.length}
            </span>{" "}
            markets
          </p>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-[8px] px-2 text-xs font-semibold text-[#F3F6F9] underline decoration-white/30 underline-offset-2 hover:text-white"
            >
              Reset all filters
            </button>
          ) : null}
        </div>
      </div>

      {/* Results grid (strictly 1 col on 360px/390px) */}
      {poolsQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <PoolCardSkeleton key={i} />
          ))}
        </div>
      ) : poolsQuery.isError ? (
        <div className="kyro-card p-6 text-center">
          <p className="text-base font-semibold text-[#F3F6F9]">
            Unable to load earnings pools
          </p>
          <p className="mt-1 text-[14px] text-[#A5B4C8]">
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
        allPools.length === 0 ? (
          <div className="kyro-card p-8 text-center">
            <p className="text-base font-semibold text-[#F3F6F9]">
              No live markets deployed yet
            </p>
            <p className="mx-auto mt-1.5 max-w-lg text-[15px] text-[#A5B4C8]">
              Simulated seed pools are disabled in production. On-chain markets will appear automatically once Kyro contracts are deployed on Robinhood Chain and indexed.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2.5">
              <Link href="/trust#contracts" className="kyro-btn-secondary">
                Contract deployment status
              </Link>
              <Link href="/docs" className="kyro-btn-secondary">
                Read protocol docs
              </Link>
            </div>
          </div>
        ) : (
          <div className="kyro-card p-8 text-center">
            <p className="text-base font-semibold text-[#F3F6F9]">
              No markets match this filter
            </p>
            <p className="mt-1 text-[15px] text-[#A5B4C8]">
              Clear your search or reset filters to view all pools.
            </p>
            <button
              type="button"
              onClick={resetAllFilters}
              className="kyro-btn-secondary mt-4"
            >
              Reset filters
            </button>
          </div>
        )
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
