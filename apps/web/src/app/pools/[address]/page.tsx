"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  DISPUTE_BOND_USDC,
  DEFAULT_TRADE_AMOUNT,
  STALE_CANCEL_SECONDS,
  calculateEffectiveFeeBps,
  estimatePayoutPerUnit,
  formatAddress,
  formatCountdown,
  formatTraderCount,
  formatUsdc,
  validateTradeAmount,
  type BetDTO,
  type PoolDTO,
} from "@kyro/shared";
import { clsx } from "clsx";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  ShieldAlert,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { PoolDepthChart } from "@/components/charts/PoolDepthChart";
import { TickerLogo } from "@/components/brand/TickerLogo";
import { BeatMissBar } from "@/components/ui/BeatMissBar";
import { Dialog } from "@/components/ui/Dialog";
import { Skeleton } from "@/components/ui/Skeleton";
import { ResearchPanel } from "@/components/pools/ResearchPanel";
import {
  KyroPoolBadge,
  OutcomeBadge,
  PoolStatePill,
  StatusPill,
} from "@/components/ui/StatusPill";
import { useKyroAuth } from "@/lib/web3/auth-context";
import {
  executeCancelStalePool,
  executeDisputeOutcome,
  executeFinalizeOutcome,
  executePlaceBet,
  formatShortError,
  triggerIndexerSync,
  type FundingAsset,
} from "@/lib/web3/contracts";
import { formatShortDate, useNowSec } from "@/lib/web3/use-now";
import { RULES_REVIEWED_AT, getPoolDisplayTitle } from "@/lib/pools/format";

interface PoolDetailResponse {
  pool: PoolDTO;
  recentBets: BetDTO[];
  disputeStatus: {
    isResolving: boolean;
    disputed: boolean;
    disputeBondUsdc: number;
    disputeDeadline: number | null;
    secondsRemaining: number;
    canDispute: boolean;
    canFinalize: boolean;
    challenger: string | null;
    reason: string | null;
    evidenceUri: string | null;
  };
  quotesByTier: Array<{
    tierId: number;
    tierName: string;
    effectiveFeeBps: number;
    beatPayoutPerUnit: number;
    missPayoutPerUnit: number;
    maxBetUsdc: number;
  }>;
  storageMode: string;
}

export default function PoolDetailPage() {
  const params = useParams<{ address: string }>();
  const poolAddress = params?.address ?? "";
  const nowSec = useNowSec(1000);

  const {
    address,
    isConnected,
    chainId,
    mode,
    tierProfile,
    userDashboard,
    getWalletClient,
    openAuthModal,
    notify,
    refreshUser,
    contractsReady,
  } = useKyroAuth();

  const [side, setSide] = useState<"beat" | "miss">("beat");
  const [asset, setAsset] = useState<FundingAsset>("USDC");
  const [amountRaw, setAmountRaw] = useState(DEFAULT_TRADE_AMOUNT);
  const [researchOpen, setResearchOpen] = useState(false);
  const [placing, setPlacing] = useState(false);

  const [disputeOpen, setDisputeOpen] = useState(false);
  const [disputeReason, setDisputeReason] = useState("");
  const [disputeBusy, setDisputeBusy] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);

  const detailQuery = useQuery({
    queryKey: ["pool-detail", poolAddress, tierProfile?.effectiveTier ?? 1],
    enabled: Boolean(poolAddress),
    queryFn: async () => {
      const tier = tierProfile?.effectiveTier ?? 1;
      const res = await fetch(`/api/pools/${poolAddress}?tier=${tier}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("Pool not found");
      return (await res.json()) as PoolDetailResponse;
    },
  });

  const pool = detailQuery.data?.pool ?? null;
  const disputeStatus = detailQuery.data?.disputeStatus ?? null;
  const recentBets = detailQuery.data?.recentBets ?? [];

  const isTokenPool = pool?.poolType === "token";
  useEffect(() => {
    if (!pool) return;
    setAmountRaw(DEFAULT_TRADE_AMOUNT);
    setAsset(pool.poolType === "token" ? "KYRO" : "USDC");
  }, [pool?.address, pool?.poolType]);
  const effectiveAsset: FundingAsset = isTokenPool ? "KYRO" : asset;
  const amountNum = Number(amountRaw);
  const validNum = Number.isFinite(amountNum) && amountNum > 0 ? amountNum : 0;
  const unitStake = isTokenPool
    ? validNum
    : effectiveAsset === "ETH"
      ? validNum * 3000
      : validNum;

  const tierDiscountBps = tierProfile?.feeDiscountBps ?? 0;
  const effectiveFeeBps = pool
    ? calculateEffectiveFeeBps(pool.protocolFeeBps, tierDiscountBps)
    : 250;

  const payoutPerUnit = useMemo(() => {
    if (!pool) return 1;
    const isBeat = side === "beat";
    return estimatePayoutPerUnit(
      isBeat,
      pool.beatTotal + (isBeat ? unitStake : 0),
      pool.missTotal + (!isBeat ? unitStake : 0),
      pool.protocolFeeBps,
      tierDiscountBps,
      isTokenPool ? pool.boostedPrizePool : 0
    );
  }, [pool, side, unitStake, tierDiscountBps, isTokenPool]);

  const balances = userDashboard?.balances ?? {
    eth: 0,
    usdc: 0,
    usdt: 0,
    kyro: 0,
  };
  const assetBalance =
    effectiveAsset === "USDC"
      ? balances.usdc
      : effectiveAsset === "USDT"
        ? balances.usdt
        : effectiveAsset === "ETH"
          ? balances.eth
          : balances.kyro;
  const amountIssue = validateTradeAmount(
    amountRaw,
    assetBalance,
    isConnected && Boolean(userDashboard?.balances)
  );

  if (detailQuery.isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-40" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            <Skeleton className="h-44 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
          <div className="lg:col-span-4">
            <Skeleton className="h-96 w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (detailQuery.isError || !pool) {
    return (
      <div className="kyro-card mx-auto max-w-lg p-8 text-center">
        <h1 className="text-xl font-bold text-[#F3F6F9]">Pool not found</h1>
        <p className="mt-2 text-sm text-[#A5B4C8]">
          The requested earnings pool address could not be loaded.
        </p>
        <Link href="/pools" className="kyro-btn-primary mt-5">
          Back to Open Pools
        </Link>
      </div>
    );
  }

  const canBet = pool.state === "Open" && (nowSec === null || nowSec < pool.lockTime);
  const canCancelStale =
    (pool.state === "Open" || pool.state === "Locked") &&
    nowSec !== null &&
    nowSec >= pool.reportTime + STALE_CANCEL_SECONDS;

  const handleInlineBet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConnected || !address) {
      openAuthModal();
      return;
    }
    if (!contractsReady || mode !== "live") {
      notify(
        `Smart contracts are not yet deployed on chain ${chainId}. Live betting is disabled.`,
        "error"
      );
      return;
    }
    if (amountIssue !== null || !canBet) return;
    setPlacing(true);
    try {
      const walletClient = await getWalletClient();
      if (!walletClient) {
        notify("Wallet signer unavailable. Reconnect your browser wallet.", "error");
        return;
      }
      const hash = await executePlaceBet({
        walletClient,
        chainId,
        owner: address,
        pool,
        isBeat: side === "beat",
        fundingAsset: effectiveAsset,
        amountInput: validNum,
      });
      await triggerIndexerSync();
      await Promise.all([detailQuery.refetch(), refreshUser()]);
      notify(`Bet placed on ${pool.ticker} (${hash.slice(0, 10)}...).`, "success");
    } catch (err) {
      notify(formatShortError(err), "error");
    } finally {
      setPlacing(false);
    }
  };

  const handleSubmitDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConnected || !address) {
      setDisputeOpen(false);
      openAuthModal();
      return;
    }
    if (!contractsReady || mode !== "live") {
      notify(
        `Smart contracts are not yet deployed on chain ${chainId}. Disputes are disabled.`,
        "error"
      );
      return;
    }
    if (!disputeReason.trim()) return;
    setDisputeBusy(true);
    try {
      const walletClient = await getWalletClient();
      if (!walletClient) {
        notify("Wallet signer unavailable. Reconnect your browser wallet.", "error");
        return;
      }
      const hash = await executeDisputeOutcome({
        walletClient,
        chainId,
        owner: address,
        poolAddress: pool.address as `0x${string}`,
        reason: disputeReason,
      });
      await triggerIndexerSync();
      await detailQuery.refetch();
      notify(`Dispute filed (${hash.slice(0, 10)}...).`, "success");
      setDisputeReason("");
      setDisputeOpen(false);
    } catch (err) {
      notify(formatShortError(err), "error");
    } finally {
      setDisputeBusy(false);
    }
  };

  const handleFinalize = async () => {
    if (!isConnected) {
      openAuthModal();
      return;
    }
    if (!contractsReady || mode !== "live") {
      notify(
        `Smart contracts are not yet deployed on chain ${chainId}. Finalization is disabled.`,
        "error"
      );
      return;
    }
    setActionBusy("finalize");
    try {
      const walletClient = await getWalletClient();
      if (!walletClient) {
        notify("Wallet signer unavailable. Reconnect your browser wallet.", "error");
        return;
      }
      const hash = await executeFinalizeOutcome({
        walletClient,
        chainId,
        poolAddress: pool.address as `0x${string}`,
      });
      await triggerIndexerSync();
      await Promise.all([detailQuery.refetch(), refreshUser()]);
      notify(`Outcome finalized (${hash.slice(0, 10)}...).`, "success");
    } catch (err) {
      notify(formatShortError(err), "error");
    } finally {
      setActionBusy(null);
    }
  };

  const handleCancelStale = async () => {
    if (!isConnected) {
      openAuthModal();
      return;
    }
    if (!contractsReady || mode !== "live") {
      notify(
        `Smart contracts are not yet deployed on chain ${chainId}. Cancellation is disabled.`,
        "error"
      );
      return;
    }
    setActionBusy("cancel");
    try {
      const walletClient = await getWalletClient();
      if (!walletClient) {
        notify("Wallet signer unavailable. Reconnect your browser wallet.", "error");
        return;
      }
      const hash = await executeCancelStalePool({
        walletClient,
        chainId,
        poolAddress: pool.address as `0x${string}`,
        poolType: pool.poolType,
      });
      await triggerIndexerSync();
      await Promise.all([detailQuery.refetch(), refreshUser()]);
      notify(`Stale pool cancelled (${hash.slice(0, 10)}...).`, "success");
    } catch (err) {
      notify(formatShortError(err), "error");
    } finally {
      setActionBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <Link
        href="/pools"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#A5B4C8] hover:text-[#F3F6F9]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to Open Pools
      </Link>

      {/* 24-Hour Dispute Window Banner */}
      {disputeStatus?.isResolving || pool.disputed ? (
        <section
          role="region"
          aria-label="24-hour dispute window"
          className={clsx(
            "flex flex-wrap items-center justify-between gap-4 rounded-[14px] border px-5 py-4",
            pool.disputed
              ? "border-[rgba(220,38,38,0.40)] bg-[rgba(220,38,38,0.10)]"
              : "border-[rgba(240,178,74,0.36)] bg-[rgba(240,178,74,0.08)]"
          )}
        >
          <div className="flex items-start gap-3">
            {pool.disputed ? (
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#F87171]" aria-hidden="true" />
            ) : (
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#F4C46B]" aria-hidden="true" />
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-[#F3F6F9]">
                  {pool.disputed
                    ? "Outcome challenged — under review"
                    : "24-hour Dispute Window active"}
                </h2>
                <OutcomeBadge outcome={pool.proposedOutcome} label={`Proposed: ${pool.proposedOutcome}`} />
              </div>
              <p className="mt-1 text-[13px] text-[#A5B4C8]">
                {pool.disputed
                  ? `Challenger bond posted (${DISPUTE_BOND_USDC} USDC). Reason: ${pool.disputeReason ?? "Under manual verification."}`
                  : disputeStatus?.disputeDeadline && nowSec !== null
                    ? `Time left to challenge: ${formatCountdown(disputeStatus.disputeDeadline, nowSec)} · Bond: ${DISPUTE_BOND_USDC} USDC (refunded if upheld).`
                    : `Challenge incorrect results within 24 hours by posting a ${DISPUTE_BOND_USDC} USDC refundable bond.`}
              </p>
              {pool.evidenceUri ? (() => {
                const raw = pool.evidenceUri.trim();
                const safeHref = raw.startsWith("ipfs://")
                  ? `https://ipfs.io/ipfs/${raw.slice(7)}`
                  : /^https?:\/\//i.test(raw)
                    ? raw
                    : null;
                return safeHref ? (
                  <a
                    href={safeHref}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-[#7DD3FC] hover:underline"
                  >
                    View proposed evidence
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                ) : (
                  <span className="mt-1.5 inline-block font-mono text-xs text-[#8A9AB0]">
                    Evidence: {raw}
                  </span>
                );
              })() : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {disputeStatus?.canDispute ? (
              <button
                type="button"
                onClick={() => setDisputeOpen(true)}
                className="kyro-btn-secondary border-[rgba(240,178,74,0.4)] text-[#F4C46B] hover:border-[#F4C46B]"
              >
                Challenge / Dispute
              </button>
            ) : null}
            {disputeStatus?.canFinalize ? (
              <button
                type="button"
                disabled={actionBusy !== null}
                onClick={() => void handleFinalize()}
                className="kyro-btn-primary"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {actionBusy === "finalize" ? "Finalizing..." : "Finalize Outcome"}
              </button>
            ) : null}
          </div>
        </section>
      ) : null}

      {/* Main 12-col grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left column: Earnings Header, Depth Chart, Recent Bets */}
        <div className="space-y-6 lg:col-span-8">
          {/* Header Card */}
          <section className={clsx("p-6", isTokenPool ? "kyro-card-accent" : "kyro-card")}>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-2xl font-bold tracking-[-0.02em] text-[#F3F6F9] sm:text-3xl">
                    <span className="mr-2 inline-flex h-6 w-8 shrink-0 items-center justify-center align-middle">
                      <TickerLogo symbol={pool.ticker} />
                    </span>
                    {getPoolDisplayTitle(pool)}
                  </h1>
                  <span className="text-sm font-medium text-[#8A9AB0]">
                    {pool.quarterLabel}
                  </span>
                  {isTokenPool ? <KyroPoolBadge /> : null}
                  {pool.earlyAccessLabel ? (
                    <StatusPill tone="info" className="uppercase tracking-[0.04em]">
                      {pool.earlyAccessLabel}
                    </StatusPill>
                  ) : null}
                  <PoolStatePill state={pool.state} disputed={pool.disputed} />
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    aria-expanded={researchOpen}
                    onClick={() => setResearchOpen(true)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    Research
                  </button>
                </div>
                <p className="mt-1 text-[15px] text-[#A5B4C8]">
                  {pool.company} · {pool.sector}
                </p>
              </div>
              {pool.state === "Settled" && pool.finalOutcome !== "None" ? (
                <OutcomeBadge outcome={pool.finalOutcome} label={`Final: ${pool.finalOutcome}`} />
              ) : null}
            </div>
            <p className="mt-2 text-xs text-[#8A9AB0]">
              {formatTraderCount(pool.bettorCount)}
              {pool.bettorCount === 0 && pool.totalPool > 0
                ? " · Pool totals include seed/creator liquidity; no bet events recorded"
                : ""}
            </p>

            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] p-3">
                <span className="block text-xs font-semibold uppercase tracking-[0.04em] text-[#8A9AB0]">
                  Consensus EPS
                </span>
                <span className="mt-1 block font-mono text-base font-semibold tabular-nums text-[#F3F6F9]">
                  {pool.consensusEps}
                </span>
              </div>
              <div className="rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] p-3">
                <span className="block text-xs font-semibold uppercase tracking-[0.04em] text-[#8A9AB0]">
                  Actual EPS
                </span>
                <span className="mt-1 block font-mono text-base font-semibold tabular-nums text-[#F3F6F9]">
                  {pool.actualEps ?? "Pending"}
                </span>
              </div>
              <div className="rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] p-3">
                <span className="block text-xs font-semibold uppercase tracking-[0.04em] text-[#8A9AB0]">
                  Lock time
                </span>
                <span className="mt-1 block font-mono text-xs font-medium tabular-nums text-[#F3F6F9]">
                  {formatShortDate(pool.lockTime)}
                </span>
              </div>
              <div className="rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] p-3">
                <span className="block text-xs font-semibold uppercase tracking-[0.04em] text-[#8A9AB0]">
                  Report time
                </span>
                <span className="mt-1 block font-mono text-xs font-medium tabular-nums text-[#F3F6F9]">
                  {formatShortDate(pool.reportTime)}
                </span>
              </div>
            </div>

            <div className="mt-5 space-y-2 border-t border-[rgba(255,255,255,0.08)] pt-4 text-[13px] text-[#A5B4C8]">
              <p>
                <span className="font-semibold text-[#F3F6F9]">Fixed rule:</span>{" "}
                Reported EPS above consensus = Beat. Equal or below = Miss.{" "}
                <Link href="/docs#eps-sources" className="break-all underline decoration-white/25 underline-offset-2 hover:text-[#F3F6F9]">
                  Rules ({RULES_REVIEWED_AT})
                </Link>
              </p>
              <p className="min-w-0 break-words [overflow-wrap:anywhere]">
                <span className="font-semibold text-[#F3F6F9]">Data source:</span>{" "}
                <Link href="/docs#eps-sources" className="underline decoration-white/25 underline-offset-2 hover:text-[#F3F6F9]">
                  {pool.dataSource}
                </Link>{" "}
                · Pool address{" "}
                <span className="break-all font-mono text-xs text-[#F3F6F9]">
                  {formatAddress(pool.address, 6)}
                </span>
              </p>
            </div>

            <BeatMissBar beatSharePct={pool.beatSharePct} className="mt-5" />
          </section>

          {/* Depth & Payout Curve Chart */}
          <PoolDepthChart
            beatTotal={pool.beatTotal}
            missTotal={pool.missTotal}
            settlementSymbol={pool.settlementSymbol}
            protocolFeeBps={pool.protocolFeeBps}
            tierDiscountBps={tierDiscountBps}
            boostedPrizePool={isTokenPool ? pool.boostedPrizePool : 0}
          />

          {/* Recent Bets Table */}
          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-[#F3F6F9]">
              Recent bets ({recentBets.length})
            </h2>
            {recentBets.length === 0 ? (
              <div className="kyro-card p-6 text-sm text-[#A5B4C8]">
                {pool.totalPool > 0
                  ? "No bet events have been recorded yet. The displayed pool liquidity is seed/creator liquidity, not a bet."
                  : "No bets recorded yet. Be the first to place a Beat or Miss position."}
              </div>
            ) : (
              <div
                tabIndex={0}
                role="region"
                aria-label="Recent pool bets"
                className="table-wrapper"
              >
                <table
                  style={
                    {
                      "--label-2": '"Side"',
                      "--label-3": '"Amount"',
                      "--label-4": '"Asset"',
                      "--label-5": '"Time"',
                    } as React.CSSProperties
                  }
                >
                  <thead>
                    <tr>
                      <th>Trader</th>
                      <th>Side</th>
                      <th>Amount</th>
                      <th>Asset</th>
                      <th>Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentBets.map((bet) => (
                      <tr key={bet.id}>
                        <th className="font-mono text-xs">
                          {formatAddress(bet.bettor, 4)}
                        </th>
                        <td>
                          <OutcomeBadge outcome={bet.isBeat ? "Beat" : "Miss"} />
                        </td>
                        <td className="font-mono tabular-nums">
                          {bet.amount.toLocaleString()} {bet.settlementSymbol}
                        </td>
                        <td className="font-mono text-xs text-[#A5B4C8]">
                          {bet.fundingAsset}
                        </td>
                        <td className="font-mono text-xs tabular-nums text-[#8A9AB0]">
                          {formatShortDate(bet.timestamp)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        {/* Right column: Inline Bet Panel + Stale Cancel Control */}
        <aside className="space-y-4 lg:col-span-4">
          <div className="kyro-card sticky top-20 p-5">
            <h2 className="text-base font-semibold text-[#F3F6F9]">
              Place position
            </h2>
            <p className="mt-1 flex items-center gap-1.5 font-mono text-xs tabular-nums text-[#38BDF8]">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {nowSec === null
                ? "—"
                : canBet
                  ? `Locks in ${formatCountdown(pool.lockTime, nowSec)}`
                  : `Pool ${pool.state}`}
            </p>

            <form onSubmit={handleInlineBet} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSide("beat")}
                  aria-pressed={side === "beat"}
                  className={clsx(
                    "inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[10px] border text-sm font-semibold",
                    side === "beat"
                      ? "border-[rgba(34,181,91,0.65)] bg-[rgba(34,181,91,0.22)] text-[#5CE08B]"
                      : "border-[rgba(255,255,255,0.08)] bg-[#151B22] text-[#A5B4C8]"
                  )}
                >
                  <TrendingUp className="h-4 w-4" aria-hidden="true" />
                  BEAT
                </button>
                <button
                  type="button"
                  onClick={() => setSide("miss")}
                  aria-pressed={side === "miss"}
                  className={clsx(
                    "inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[10px] border text-sm font-semibold",
                    side === "miss"
                      ? "border-[rgba(220,38,38,0.65)] bg-[rgba(220,38,38,0.22)] text-[#F87171]"
                      : "border-[rgba(255,255,255,0.08)] bg-[#151B22] text-[#A5B4C8]"
                  )}
                >
                  <TrendingDown className="h-4 w-4" aria-hidden="true" />
                  MISS
                </button>
              </div>

              {!isTokenPool ? (
                <div className="grid grid-cols-3 gap-2">
                  {(["USDC", "USDT", "ETH"] as FundingAsset[]).map((a) => (
                    <button
                      key={a}
                      type="button"
                      onClick={() => {
                        setAsset(a);
                        setAmountRaw(DEFAULT_TRADE_AMOUNT);
                      }}
                      aria-pressed={asset === a}
                      className={clsx(
                        "min-h-[44px] rounded-[8px] border text-xs font-semibold",
                        asset === a
                          ? "border-[var(--border-strong)] bg-[var(--bg-hover)] text-[var(--text-primary)]"
                          : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                      )}
                    >
                      {a}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="rounded-[8px] border border-[rgba(96,194,240,0.36)] bg-[rgba(96,194,240,0.10)] px-3 py-2 text-xs font-semibold text-[#7DD3FC]">
                  $KYRO token-only pool · Boosted prize pool
                </div>
              )}

              <div>
                <label
                  htmlFor="inline-bet-amount"
                  className="mb-1.5 flex items-center justify-between text-xs text-[#A5B4C8]"
                >
                  <span className="font-semibold uppercase tracking-[0.04em]">
                    Amount ({effectiveAsset})
                  </span>
                  <span className="font-mono tabular-nums text-[#8A9AB0]">
                    Bal:{" "}
                    {effectiveAsset === "USDC"
                      ? balances.usdc.toLocaleString()
                      : effectiveAsset === "USDT"
                        ? balances.usdt.toLocaleString()
                        : effectiveAsset === "ETH"
                          ? balances.eth.toFixed(3)
                          : balances.kyro.toLocaleString()}
                  </span>
                </label>
                <input
                  id="inline-bet-amount"
                  type="number"
                  min="0"
                  step="any"
                  value={amountRaw}
                  placeholder="Enter amount"
                  onChange={(e) => setAmountRaw(e.target.value)}
                  className="min-h-[44px] w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3.5 font-mono text-base tabular-nums text-[#F3F6F9] focus:border-[#E2E8F0]"
                />
              </div>
              {amountIssue === "empty" ? (
                <p className="text-xs text-[#8A9AB0]">Enter an amount to continue.</p>
              ) : amountIssue === "zero" ? (
                <p className="text-xs text-[#F87171]">Amount must be greater than zero.</p>
              ) : amountIssue === "invalid" ? (
                <p className="text-xs text-[#F87171]">Enter a valid amount.</p>
              ) : amountIssue === "over-balance" ? (
                <p className="text-xs text-[#F87171]">
                  Insufficient {effectiveAsset} balance. Reduce the amount or use the faucet.
                </p>
              ) : null}

              <div className="space-y-2 rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] p-3 text-xs">
                <p className="text-[13px] leading-relaxed text-[#A5B4C8]">
                  If you win, you get about{" "}
                  <span className="font-mono font-semibold tabular-nums text-[#F3F6F9]">
                    {payoutPerUnit.toFixed(2)}×
                  </span>{" "}
                  per{" "}
                  <span className="font-mono font-semibold tabular-nums text-[#F3F6F9]">
                    1 {pool.settlementSymbol}
                  </span>
                </p>
                <div className="flex justify-between pt-1">
                  <span className="text-[#A5B4C8]">Est. payout</span>
                  <span className="font-mono font-semibold tabular-nums text-[#F3F6F9]">
                    {(unitStake * payoutPerUnit).toFixed(2)} {pool.settlementSymbol}
                  </span>
                </div>
                <div className="flex justify-between">
                  <Link
                    href="/docs#fees"
                    className="text-[#A5B4C8] underline decoration-white/25 underline-offset-2 hover:text-[#F3F6F9]"
                  >
                    Effective fee
                  </Link>
                  <span className="font-mono font-semibold tabular-nums text-[#F3F6F9]">
                    {(effectiveFeeBps / 100).toFixed(2)}%
                  </span>
                </div>
                {!isTokenPool ? (
                  <div className="flex items-center justify-between text-[#7DD3FC]">
                    <Link
                      href="/docs#bonuses"
                      className="inline-flex items-center gap-1 underline decoration-[#7DD3FC]/35 underline-offset-2 hover:text-[#F3F6F9]"
                    >
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                      Bonus back
                    </Link>
                    <span className="font-mono font-semibold tabular-nums text-[#F3F6F9]">
                      {(((tierProfile?.bonusBackBps ?? 500) +
                        (tierProfile?.convictionMultiplierBps ?? 0)) /
                        100).toFixed(1)}
                      %
                    </span>
                  </div>
                ) : null}
              </div>

              <button
                type="submit"
                disabled={placing || amountIssue !== null || (isConnected && !canBet)}
                className={clsx(
                  "w-full",
                  !isConnected
                    ? "kyro-btn-primary"
                    : side === "beat"
                      ? "kyro-btn-beat"
                      : "kyro-btn-miss"
                )}
              >
                {!isConnected
                  ? "Sign in to bet"
                  : !canBet
                    ? "Betting closed"
                    : placing
                      ? "Submitting..."
                      : `Confirm ${side.toUpperCase()} · ${validNum || 0} ${effectiveAsset}`}
              </button>
            </form>

            {pool.state === "Settled" || pool.state === "Cancelled" ? (
              <div className="mt-4 border-t border-[rgba(255,255,255,0.08)] pt-4">
                <p className="text-xs text-[#A5B4C8]">
                  {pool.state === "Cancelled"
                    ? "This pool was cancelled. Claim a full 0%-fee refund for any stake."
                    : `Pool settled as ${pool.finalOutcome.toUpperCase()}. Claim winning payouts and check $KYRO bonus rewards.`}
                </p>
                <Link href="/closed" className="kyro-btn-primary mt-2.5 w-full">
                  {pool.state === "Cancelled" ? "Claim Refund on /closed" : "Claim Payout on /closed"}
                </Link>
              </div>
            ) : null}

            {/* Stale pool refund safeguard */}
            {canCancelStale ? (
              <div className="mt-4 border-t border-[rgba(255,255,255,0.08)] pt-4">
                <p className="text-xs text-[#A5B4C8]">
                  More than 7 days have passed since the scheduled report without resolution.
                </p>
                <button
                  type="button"
                  disabled={actionBusy !== null}
                  onClick={() => void handleCancelStale()}
                  className="kyro-btn-secondary mt-2.5 w-full"
                >
                  {actionBusy === "cancel" ? "Cancelling..." : "Cancel & Refund"}
                </button>
              </div>
            ) : null}
          </div>

          <div className="kyro-card p-4 text-xs text-[#8A9AB0]">
            <p className="font-semibold text-[#F3F6F9]">Safety guarantees</p>
            <p className="mt-1 leading-relaxed">
              Every pool is subject to a 24-hour dispute window ({formatUsdc(DISPUTE_BOND_USDC, { decimals: 0 })} refundable bond) and an automatic 7-day stale refund safeguard.{" "}
              <Link href="/docs#eps-sources" className="underline decoration-white/25 underline-offset-2 hover:text-[#F3F6F9]">
                Read rules
              </Link>
            </p>
          </div>
        </aside>
      </div>

      {/* Challenge / Dispute Native Modal */}
      <Dialog
        open={disputeOpen}
        onClose={() => setDisputeOpen(false)}
        id="kyro-dispute-dialog"
        title={`Challenge ${getPoolDisplayTitle(pool)} outcome`}
        description={`Post a ${DISPUTE_BOND_USDC} USDC bond to pause settlement for review. The bond is refunded if your dispute is upheld.`}
      >
        <form onSubmit={handleSubmitDispute} className="space-y-4">
          <div className="rounded-[10px] border border-[rgba(240,178,74,0.34)] bg-[rgba(240,178,74,0.08)] p-3 text-xs text-[#F4C46B]">
            Proposed outcome: <strong className="uppercase">{pool.proposedOutcome}</strong>. Provide an SEC filing or official earnings release link supporting your challenge.
          </div>
          <div>
            <label
              htmlFor="dispute-reason"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.04em] text-[#A5B4C8]"
            >
              Reason &amp; evidence link
            </label>
            <textarea
              id="dispute-reason"
              required
              rows={4}
              value={disputeReason}
              onChange={(e) => setDisputeReason(e.target.value)}
              placeholder="e.g. Form 8-K reports diluted EPS of $0.81 vs $0.84 consensus (https://sec.gov/...)"
              className="w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] p-3 text-sm text-[#F3F6F9] placeholder-[#8595AA] focus:border-[#E2E8F0]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDisputeOpen(false)}
              className="kyro-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={disputeBusy || !disputeReason.trim()}
              className="kyro-btn-primary"
            >
              {disputeBusy
                ? "Submitting bond..."
                : `Post ${DISPUTE_BOND_USDC} USDC Bond`}
            </button>
          </div>
        </form>
      </Dialog>
      <ResearchPanel
        pool={pool}
        open={researchOpen}
        onClose={() => setResearchOpen(false)}
      />
    </div>
  );
}
