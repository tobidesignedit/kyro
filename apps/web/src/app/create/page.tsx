"use client";

import { getActiveDeployment, getRpcUrlForChain } from "@/lib/web3/wagmi-config";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Coins,
  PlusCircle,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { createPublicClient, http, parseUnits } from "viem";
import {
  APEX_CREATION_BOND_KYRO,
  CREATOR_FEE_SHARE_BPS,
  LOCK_BEFORE_REPORT_SECONDS,
  MARKET_CREATION_BOND_KYRO,
  PROTOCOL_FEE_BPS,
  SECTORS,
  formatKyro,
  formatUsdc,
  getChainById,
  kyroTokenAbi,
  poolFactoryAbi,
  type EarningsCalendarItemDTO,
} from "@kyro/shared";
import { useKyroAuth } from "@/lib/web3/auth-context";
import { TierBadgeIcon } from "@/components/brand/TierBadgeIcon";

type EarlyAccessOption = "public" | "operator" | "apex";

export default function CreateMarketPage() {
  const {
    isConnected,
    chainId,
    mode,
    tierProfile,
    userDashboard,
    openAuthModal,
    refreshUser,
    getWalletClient,
    notify,
    contractsReady,
  } = useKyroAuth();

  const [calendar, setCalendar] = useState<EarningsCalendarItemDTO[]>([]);
  const [calendarSource, setCalendarSource] = useState<string>("unconfigured");
  const [calendarStatus, setCalendarStatus] = useState<string>("unconfigured");
  const [loadingCalendar, setLoadingCalendar] = useState(true);
  const [useCustomTicker, setUseCustomTicker] = useState(false);

  const [selectedTicker, setSelectedTicker] = useState("");
  const [customTicker, setCustomTicker] = useState("");
  const [customCompany, setCustomCompany] = useState("");
  const [customSector, setCustomSector] = useState<string>(SECTORS[0]);
  const [customReportDate, setCustomReportDate] = useState(() => {
    const d = new Date(Date.now() + 5 * 86_400_000);
    return d.toISOString().slice(0, 10);
  });
  const [customConsensusEps, setCustomConsensusEps] = useState("1.25");
  const [customDataSource, setCustomDataSource] = useState("SEC EDGAR / Company IR");

  const [poolType, setPoolType] = useState<"standard" | "token">("standard");
  const [earlyAccess, setEarlyAccess] = useState<EarlyAccessOption>("public");
  const [estVolume, setEstVolume] = useState(50000);
  const [submitting, setSubmitting] = useState(false);
  const [createdResult, setCreatedResult] = useState<{
    ticker: string;
    poolType: "standard" | "token";
    txHash: string;
    bondKyro: number;
  } | null>(null);

  const deployment = useMemo(() => getActiveDeployment(chainId), [chainId]);
  const chain = useMemo(() => getChainById(chainId), [chainId]);
  const contractsDeployed = Boolean(contractsReady && deployment);
  const isLiveTxReady = Boolean(contractsDeployed && mode === "live" && isConnected);

  const isApex = (tierProfile?.effectiveTier ?? 1) === 4;
  const bondKyro = isApex ? APEX_CREATION_BOND_KYRO : MARKET_CREATION_BOND_KYRO;
  const kyroBalance = userDashboard?.balances.kyro ?? 0;
  const hasEnoughBond = kyroBalance >= bondKyro;

  useEffect(() => {
    let active = true;
    fetch("/api/earnings")
      .then((res) => res.json())
      .then((data: { items?: EarningsCalendarItemDTO[]; source?: string; status?: string }) => {
        if (!active) return;
        const items = data.items ?? [];
        setCalendar(items);
        setCalendarSource(data.source ?? "unconfigured");
        setCalendarStatus(data.status ?? data.source ?? "unconfigured");
        const firstOpen = items.find((i) => !i.poolAddress) ?? items[0];
        if (firstOpen) setSelectedTicker(firstOpen.ticker);
      })
      .catch(() => {
        if (active) {
          setCalendar([]);
          setCalendarStatus("error");
        }
      })
      .finally(() => {
        if (active) setLoadingCalendar(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedItem = useMemo(
    () => calendar.find((item) => item.ticker === selectedTicker) ?? null,
    [calendar, selectedTicker]
  );

  const resolvedDetails = useMemo(() => {
    const parsedTs = Math.floor(new Date(`${customReportDate}T21:00:00Z`).getTime() / 1000);
    const fallbackReportTime = Number.isFinite(parsedTs) ? parsedTs : 1798923600;
    if (useCustomTicker) {
      return {
        ticker: customTicker.trim().toUpperCase(),
        company: customCompany.trim(),
        sector: customSector,
        reportTime: fallbackReportTime,
        consensusEps: customConsensusEps.trim(),
        dataSource: customDataSource.trim() || "SEC EDGAR / Company IR",
      };
    }
    return {
      ticker: selectedItem?.ticker ?? "",
      company: selectedItem?.company ?? "",
      sector: selectedItem?.sector ?? SECTORS[0],
      reportTime: selectedItem?.reportTime ?? fallbackReportTime,
      consensusEps: selectedItem?.consensusEps ?? "$0.00",
      dataSource:
        selectedItem?.dataSource === "finnhub"
          ? "Finnhub Earnings Calendar"
          : selectedItem?.dataSource === "fmp"
            ? "Financial Modeling Prep"
            : "Curated Earnings Calendar",
    };
  }, [
    useCustomTicker,
    customTicker,
    customCompany,
    customSector,
    customReportDate,
    customConsensusEps,
    customDataSource,
    selectedItem,
  ]);

  const lockTimeSec = resolvedDetails.reportTime - LOCK_BEFORE_REPORT_SECONDS;
  const earlyAccessOffsetSec =
    earlyAccess === "apex" ? 86_400 : earlyAccess === "operator" ? 3_600 : 0;
  const publicOpenTimeSec =
    earlyAccessOffsetSec > 0
      ? Math.max(Math.floor(Date.now() / 1000) + 60, Math.floor(Date.now() / 1000) + earlyAccessOffsetSec)
      : Math.floor(Date.now() / 1000);

  // Creator fee share estimate: assumes ~50% winning profit ratio on pool volume
  const estLosingSide = estVolume * 0.5;
  const estProtocolFee = (estLosingSide * PROTOCOL_FEE_BPS) / 10_000;
  const estCreatorShare = (estProtocolFee * CREATOR_FEE_SHARE_BPS) / 10_000;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConnected) {
      openAuthModal();
      return;
    }
    if (!resolvedDetails.ticker || !resolvedDetails.company) {
      notify("Select an earnings event or enter ticker and company name.", "error");
      return;
    }
    if (!isLiveTxReady || !deployment || !chain) {
      notify("On-chain contracts are not deployed on this network yet. Pool creation is disabled until deployment.", "error");
      return;
    }
    if (!hasEnoughBond) {
      notify(`Need ${formatKyro(bondKyro)} for the market creation bond.`, "error");
      return;
    }

    setSubmitting(true);
    try {
      const reqStruct = {
        ticker: resolvedDetails.ticker,
        company: resolvedDetails.company,
        sector: resolvedDetails.sector,
        reportTime: BigInt(resolvedDetails.reportTime),
        publicOpenTime: BigInt(publicOpenTimeSec),
        dataSource: resolvedDetails.dataSource,
        consensusEps: resolvedDetails.consensusEps,
      };

      const walletClient = await getWalletClient();
      if (!walletClient?.account) throw new Error("Wallet signer unavailable.");
      const rpc = getRpcUrlForChain(chain.id);
      const publicClient = createPublicClient({ chain, transport: http(rpc) });

      const bondWei = parseUnits(String(bondKyro), 18);
      const approveHash = await walletClient.writeContract({
        address: deployment.kyroToken,
        abi: kyroTokenAbi,
        functionName: "approve",
        args: [deployment.poolFactory, bondWei],
        account: walletClient.account,
        chain,
      });
      await publicClient.waitForTransactionReceipt({ hash: approveHash });

      const createHash = await walletClient.writeContract({
        address: deployment.poolFactory,
        abi: poolFactoryAbi,
        functionName: poolType === "token" ? "createTokenPool" : "createEarningsPool",
        args: [reqStruct],
        account: walletClient.account,
        chain,
      });
      await publicClient.waitForTransactionReceipt({ hash: createHash });
      await refreshUser();
      setCreatedResult({
        ticker: resolvedDetails.ticker,
        poolType,
        txHash: createHash,
        bondKyro,
      });
      notify(`Created ${resolvedDetails.ticker} earnings pool on-chain.`, "success");
    } catch (err) {
      notify(err instanceof Error ? err.message.slice(0, 140) : "Pool creation failed.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#8A9AB0]">
            Community Market Factory
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-[-0.02em] text-[#F3F6F9] sm:text-3xl">
            Create an Earnings Market
          </h1>
          <p className="mt-1.5 text-sm text-[#A5B4C8]">
            Pick an upcoming report or enter a custom tokenized ticker, post your refundable $KYRO bond, and earn 20% of protocol fees.
          </p>
        </div>

        <span className="shrink-0 font-mono text-xs text-[#8A9AB0]">
          Calendar source: {calendarSource === "unconfigured" ? "Not configured" : calendarSource}
        </span>
      </div>

      {!contractsDeployed && (
        <div
          role="status"
          className="mt-6 rounded-[12px] border border-[rgba(240,178,74,0.34)] bg-[rgba(240,178,74,0.08)] p-4 text-sm text-[#F4C46B]"
        >
          Smart contracts are not deployed on {chain?.name ?? `chain ${chainId}`} yet. You can preview pool parameters here, but on-chain pool creation is disabled until deployment.
        </div>
      )}

      {createdResult && (
        <div className="kyro-card-accent mt-6 flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#5CE08B]" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-[#F3F6F9]">
                {createdResult.ticker} {createdResult.poolType === "token" ? "$KYRO POOL" : "USDC Pool"} created on-chain
              </h2>
              <p className="mt-0.5 font-mono text-xs text-[#A5B4C8] tabular-nums">
                Bond locked: {formatKyro(createdResult.bondKyro)} · Ref: {createdResult.txHash.slice(0, 14)}...
              </p>
            </div>
          </div>
          <Link href="/pools" className="kyro-btn-primary shrink-0">
            Browse Markets
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-6 grid gap-6 lg:grid-cols-3">
        {/* Left: Form */}
        <div className="space-y-6 lg:col-span-2">
          {/* Step 1: Earnings Picker */}
          <section className="kyro-card p-5" aria-labelledby="step1-heading">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="step1-heading" className="text-base font-semibold text-[#F3F6F9]">
                1. Choose Earnings Event
              </h2>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setUseCustomTicker(false)}
                  className={
                    !useCustomTicker
                      ? "kyro-btn-primary min-h-[36px] px-3 text-xs"
                      : "kyro-btn-secondary min-h-[36px] px-3 text-xs"
                  }
                >
                  Upcoming Calendar
                </button>
                <button
                  type="button"
                  onClick={() => setUseCustomTicker(true)}
                  className={
                    useCustomTicker
                      ? "kyro-btn-primary min-h-[36px] px-3 text-xs"
                      : "kyro-btn-secondary min-h-[36px] px-3 text-xs"
                  }
                >
                  Custom Ticker
                </button>
              </div>
            </div>

            {!useCustomTicker ? (
              <div className="mt-4">
                {loadingCalendar ? (
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {[1, 2, 3, 4].map((i) => (
                      <div key={i} className="h-20 animate-pulse rounded-[10px] bg-[#151B22]" />
                    ))}
                  </div>
                ) : calendar.length === 0 ? (
                  <p className="rounded-[10px] bg-[#151B22] p-4 text-sm text-[#A5B4C8]">
                    {calendarStatus === "rate-limited"
                      ? "Earnings calendar feed is temporarily rate-limited. Retry shortly or switch to Custom Ticker."
                      : calendarStatus === "error"
                        ? "Earnings calendar feed returned an error. Switch to Custom Ticker to configure manually."
                        : "Live earnings calendar is unconfigured (FINNHUB_API_KEY / FMP_API_KEY not set). Switch to Custom Ticker to configure manually."}
                  </p>
                ) : (
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {calendar.map((item) => {
                      const active = selectedTicker === item.ticker;
                      return (
                        <button
                          key={item.ticker}
                          type="button"
                          onClick={() => setSelectedTicker(item.ticker)}
                          className={`rounded-[10px] border p-3.5 text-left transition-colors ${
                            active
                              ? "border-[#22B55B] bg-[rgba(34,181,91,0.10)]"
                              : "border-[rgba(255,255,255,0.08)] bg-[#151B22] hover:border-[rgba(255,255,255,0.16)] hover:bg-[#1B222C]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-sm font-bold text-[#F3F6F9]">
                              {item.ticker}
                            </span>
                            <span className="font-mono text-xs text-[#8A9AB0] tabular-nums">
                              {item.reportDate}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-xs text-[#A5B4C8]">{item.company}</p>
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="kyro-chip px-2 py-0.5 text-xs">{item.sector}</span>
                            <span className="font-mono text-[#F3F6F9] tabular-nums">
                              Est EPS {item.consensusEps}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="custom-ticker" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.04em] text-[#8A9AB0]">
                    Ticker Symbol
                  </label>
                  <input
                    id="custom-ticker"
                    type="text"
                    required
                    maxLength={8}
                    placeholder="e.g. AVGO"
                    value={customTicker}
                    onChange={(e) => setCustomTicker(e.target.value.toUpperCase())}
                    className="h-11 w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3 font-mono text-sm text-[#F3F6F9] focus:border-[#22B55B]"
                  />
                </div>
                <div>
                  <label htmlFor="custom-company" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.04em] text-[#8A9AB0]">
                    Company Name
                  </label>
                  <input
                    id="custom-company"
                    type="text"
                    required
                    placeholder="e.g. Broadcom Inc."
                    value={customCompany}
                    onChange={(e) => setCustomCompany(e.target.value)}
                    className="h-11 w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3 text-sm text-[#F3F6F9] focus:border-[#22B55B]"
                  />
                </div>
                <div>
                  <label htmlFor="custom-sector" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.04em] text-[#8A9AB0]">
                    Sector
                  </label>
                  <select
                    id="custom-sector"
                    value={customSector}
                    onChange={(e) => setCustomSector(e.target.value)}
                    className="h-11 w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3 text-sm text-[#F3F6F9] focus:border-[#22B55B]"
                  >
                    {SECTORS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="custom-date" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.04em] text-[#8A9AB0]">
                    Report Date (UTC)
                  </label>
                  <input
                    id="custom-date"
                    type="date"
                    required
                    value={customReportDate}
                    onChange={(e) => setCustomReportDate(e.target.value)}
                    className="h-11 w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3 font-mono text-sm text-[#F3F6F9] tabular-nums focus:border-[#22B55B]"
                  />
                </div>
                <div>
                  <label htmlFor="custom-eps" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.04em] text-[#8A9AB0]">
                    Consensus EPS
                  </label>
                  <input
                    id="custom-eps"
                    type="text"
                    required
                    placeholder="$1.25"
                    value={customConsensusEps}
                    onChange={(e) => setCustomConsensusEps(e.target.value)}
                    className="h-11 w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3 font-mono text-sm text-[#F3F6F9] tabular-nums focus:border-[#22B55B]"
                  />
                </div>
                <div>
                  <label htmlFor="custom-source" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.04em] text-[#8A9AB0]">
                    Named Data Source
                  </label>
                  <input
                    id="custom-source"
                    type="text"
                    required
                    value={customDataSource}
                    onChange={(e) => setCustomDataSource(e.target.value)}
                    className="h-11 w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3 text-sm text-[#F3F6F9] focus:border-[#22B55B]"
                  />
                </div>
              </div>
            )}
          </section>

          {/* Step 2: Pool Type & Early Access */}
          <section className="kyro-card p-5" aria-labelledby="step2-heading">
            <h2 id="step2-heading" className="text-base font-semibold text-[#F3F6F9]">
              2. Settlement Asset & Access Window
            </h2>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setPoolType("standard")}
                className={`rounded-[10px] border p-4 text-left transition-colors ${
                  poolType === "standard"
                    ? "border-[#22B55B] bg-[rgba(34,181,91,0.10)]"
                    : "border-[rgba(255,255,255,0.08)] bg-[#151B22] hover:bg-[#1B222C]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-[#F3F6F9]">Standard USDC Pool</span>
                  <Coins className="h-4 w-4 text-[#5CE08B]" aria-hidden="true" />
                </div>
                <p className="mt-1 text-xs text-[#A5B4C8]">
                  Accepts USDC, USDT, or ETH (auto-swapped). $5 min bet, $50 min side total.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setPoolType("token")}
                className={`rounded-[10px] border p-4 text-left transition-colors ${
                  poolType === "token"
                    ? "border-[#22B55B] bg-[rgba(34,181,91,0.10)]"
                    : "border-[rgba(255,255,255,0.08)] bg-[#151B22] hover:bg-[#1B222C]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-[#F3F6F9]">Token-Only $KYRO Pool</span>
                  <Sparkles className="h-4 w-4 text-[#5CE08B]" aria-hidden="true" />
                </div>
                <p className="mt-1 text-xs text-[#A5B4C8]">
                  Settled purely in $KYRO. Eligible for Treasury boosted prize pools.
                </p>
              </button>
            </div>

            <div className="mt-5">
              <span className="mb-2 block text-xs font-semibold uppercase tracking-[0.04em] text-[#8A9AB0]">
                Early Access Window
              </span>
              <div className="grid gap-2 sm:grid-cols-3">
                {[
                  { id: "public", label: "Public Open", desc: "Immediate for all tiers" },
                  { id: "operator", label: "Operator 1h", desc: "Tier 3+ gets 1h head start" },
                  { id: "apex", label: "Apex 24h", desc: "Tier 4 gets 24h head start" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setEarlyAccess(opt.id as EarlyAccessOption)}
                    className={`rounded-[10px] border p-3 text-left transition-colors ${
                      earlyAccess === opt.id
                        ? "border-[#22B55B] bg-[rgba(34,181,91,0.10)]"
                        : "border-[rgba(255,255,255,0.08)] bg-[#151B22] hover:bg-[#1B222C]"
                    }`}
                  >
                    <p className="text-sm font-semibold text-[#F3F6F9]">{opt.label}</p>
                    <p className="mt-0.5 text-xs text-[#8A9AB0]">{opt.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-5 flex items-start gap-3 rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] p-3.5">
              <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-[#38BDF8]" aria-hidden="true" />
              <div className="text-xs">
                <p className="font-semibold text-[#F3F6F9]">Automatic Lock Schedule</p>
                <p
                  className="mt-1 font-mono text-[#A5B4C8] tabular-nums"
                  suppressHydrationWarning
                >
                  Report:{" "}
                  {new Date(resolvedDetails.reportTime * 1000).toLocaleString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}{" "}
                  · Betting locks 30 min prior (
                  {new Date(lockTimeSec * 1000).toLocaleTimeString("en-US", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                  )
                </p>
              </div>
            </div>
          </section>
        </div>

        {/* Right: Bond Summary & Earnings Calculator */}
        <aside className="space-y-5">
          <div className="kyro-card-accent p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-[0.05em] text-[#8A9AB0]">
                Creation Bond
              </span>
              {tierProfile && (
                <TierBadgeIcon tier={tierProfile.effectiveTier} size={24} isTeamGranted={tierProfile.isGranted} showLabel />
              )}
            </div>

            <div className="mt-3 flex items-baseline gap-2">
              <span className="font-mono text-3xl font-semibold text-[#F3F6F9] tabular-nums">
                {formatKyro(bondKyro)}
              </span>
              {isApex && (
                <span className="text-xs font-semibold text-[#5CE08B]">
                  Apex 50% off
                </span>
              )}
            </div>
            {!isApex && (
              <p className="mt-1 text-xs text-[#8A9AB0]">
                Standard bond is 5,000 KYRO. Reach{" "}
                <Link href="/tiers" className="text-[#5CE08B] hover:underline">
                  Apex (Tier 4)
                </Link>{" "}
                for a 50% discount (2,500 KYRO).
              </p>
            )}

            <dl className="mt-4 space-y-2 border-t border-[rgba(255,255,255,0.08)] pt-4 text-xs">
              <div className="flex items-center justify-between">
                <dt className="text-[#A5B4C8]">Your $KYRO balance</dt>
                <dd
                  className={`font-mono font-semibold tabular-nums ${
                    hasEnoughBond ? "text-[#5CE08B]" : "text-[#F87171]"
                  }`}
                >
                  {formatKyro(kyroBalance)}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[#A5B4C8]">Creator fee share</dt>
                <dd className="font-mono font-semibold text-[#F3F6F9] tabular-nums">
                  {(CREATOR_FEE_SHARE_BPS / 100).toFixed(0)}% of protocol fee
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[#A5B4C8]">Bond settlement</dt>
                <dd className="text-[#F3F6F9]">Returned on clean settle</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[#A5B4C8]">Selected ticker</dt>
                <dd className="font-mono font-semibold text-[#F3F6F9]">
                  {resolvedDetails.ticker || "—"}
                </dd>
              </div>
            </dl>

            <div className="mt-4 flex items-start gap-2 rounded-[10px] border border-[rgba(240,178,74,0.30)] bg-[rgba(240,178,74,0.10)] p-3 text-xs text-[#F4C46B]">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Bonds can be slashed by the team if a submitted market uses invalid or misleading data.</span>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="kyro-btn-primary mt-5 w-full"
            >
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              {submitting
                ? "Deploying Pool..."
                : isConnected
                  ? `Post ${formatKyro(bondKyro)} & Launch`
                  : "Connect Wallet to Launch"}
            </button>
          </div>

          {/* Creator Fee Estimator */}
          <div className="kyro-card p-5">
            <h3 className="text-sm font-semibold text-[#F3F6F9]">Estimated Creator Earnings</h3>
            <p className="mt-1 text-xs text-[#8A9AB0]">
              Estimate fees based on expected total pool volume (assumes 50/50 split & 2.5% base fee).
            </p>
            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <label htmlFor="est-vol" className="text-[#A5B4C8]">
                  Expected Pool Volume
                </label>
                <span className="font-mono font-semibold text-[#F3F6F9] tabular-nums">
                  {poolType === "token" ? formatKyro(estVolume) : formatUsdc(estVolume, { decimals: 0 })}
                </span>
              </div>
              <input
                id="est-vol"
                type="range"
                min={5000}
                max={250000}
                step={5000}
                value={estVolume}
                onChange={(e) => setEstVolume(Number(e.target.value))}
                className="w-full accent-[#22B55B]"
              />
            </div>
            <div className="mt-4 space-y-2 rounded-[10px] bg-[#151B22] p-3.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#A5B4C8]">Total protocol fee (2.5%)</span>
                <span className="font-mono text-[#F3F6F9] tabular-nums">
                  {poolType === "token" ? formatKyro(estProtocolFee) : formatUsdc(estProtocolFee)}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-[rgba(255,255,255,0.08)] pt-2">
                <span className="font-semibold text-[#5CE08B]">Your 20% fee share</span>
                <span className="font-mono text-sm font-semibold text-[#5CE08B] tabular-nums">
                  {poolType === "token" ? formatKyro(estCreatorShare) : formatUsdc(estCreatorShare)}
                </span>
              </div>
            </div>
          </div>
        </aside>
      </form>
    </div>
  );
}
