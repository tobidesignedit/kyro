"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { formatKyro, formatUsdc, type BetDTO } from "@kyro/shared";
import { CheckCircle2, Coins, Sparkles, Trophy, Undo2, Wallet } from "lucide-react";
import { StatCard } from "@/components/ui/StatCard";
import { OutcomeBadge, StatusPill } from "@/components/ui/StatusPill";
import { useKyroAuth } from "@/lib/web3/auth-context";
import {
  executeClaimAll,
  executeClaimSingle,
  formatShortError,
  triggerIndexerSync,
} from "@/lib/web3/contracts";

export default function ClosedPage() {
  const {
    address,
    isConnected,
    chainId,
    mode,
    userDashboard,
    openAuthModal,
    getWalletClient,
    updateDemoBalances,
    refreshUser,
    notify,
    contractsReady,
  } = useKyroAuth();

  const [claimedIds, setClaimedIds] = useState<Set<string>>(new Set());
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const settledBets = userDashboard?.settledBets ?? [];

  const summary = useMemo(() => {
    let totalWonUsdc = 0;
    let claimableUsdc = 0;
    let refundedUsdc = 0;

    for (const bet of settledBets) {
      const isLocallyClaimed = claimedIds.has(bet.id);
      const isClaimable = bet.claimable && !bet.claimed && !isLocallyClaimed;
      const won =
        bet.poolState === "Settled" &&
        ((bet.isBeat && bet.finalOutcome === "Beat") ||
          (!bet.isBeat && bet.finalOutcome === "Miss"));

      if (bet.poolState === "Cancelled") {
        if (bet.settlementSymbol === "USDC") {
          refundedUsdc += bet.amount;
          if (isClaimable) claimableUsdc += bet.amount;
        }
      } else if (won && bet.settlementSymbol === "USDC") {
        totalWonUsdc += bet.estimatedPayout;
        if (isClaimable) claimableUsdc += bet.estimatedPayout;
      }
    }

    const claimableKyroBonus = userDashboard?.stats.claimableKyro ?? 0;
    return {
      totalWonUsdc,
      claimableUsdc,
      claimableKyroBonus,
      refundedUsdc,
    };
  }, [settledBets, claimedIds, userDashboard?.stats.claimableKyro]);

  const claimableRows = useMemo(
    () =>
      settledBets.filter(
        (b) => b.claimable && !b.claimed && !claimedIds.has(b.id)
      ),
    [settledBets, claimedIds]
  );

  if (!isConnected || !address) {
    return (
      <div className="kyro-card mx-auto max-w-2xl p-8 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-[rgba(34,181,91,0.40)] bg-[rgba(34,181,91,0.14)] text-[#5CE08B]">
          <Wallet className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-bold tracking-[-0.02em] text-[#F3F6F9]">
          Sign in to view settled results
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-[#A5B4C8]">
          Check completed earnings pools, refunds, and batch-claim winning payouts in one transaction.
        </p>
        <button
          type="button"
          onClick={openAuthModal}
          className="kyro-btn-primary mt-6"
        >
          Sign in
        </button>
      </div>
    );
  }

  const handleClaimAll = async () => {
    if (claimableRows.length === 0) return;
    setBusyKey("all");
    try {
      const uniquePools = Array.from(
        new Set(claimableRows.map((b) => b.poolAddress as `0x${string}`))
      );
      const walletClient = mode === "live" && contractsReady ? await getWalletClient() : null;
      if (walletClient && mode === "live" && contractsReady) {
        const hash = await executeClaimAll({
          walletClient,
          chainId,
          poolAddresses: uniquePools,
        });
        await triggerIndexerSync();
        await refreshUser();
        notify(`Claimed all payouts (${hash.slice(0, 10)}...).`, "success");
      } else {
        const usdcGain = claimableRows
          .filter((b) => b.settlementSymbol === "USDC")
          .reduce((s, b) => s + b.estimatedPayout, 0);
        const kyroGain = claimableRows
          .filter((b) => b.settlementSymbol === "KYRO")
          .reduce((s, b) => s + b.estimatedPayout, 0);
        updateDemoBalances({ usdc: usdcGain, kyro: kyroGain });
        setClaimedIds((prev) => {
          const next = new Set(prev);
          for (const row of claimableRows) next.add(row.id);
          return next;
        });
        notify(
          `Preview claim complete: +${formatUsdc(usdcGain)}${kyroGain > 0 ? ` and +${Math.round(kyroGain)} KYRO` : ""}.`,
          "success"
        );
      }
    } catch (err) {
      notify(formatShortError(err), "error");
    } finally {
      setBusyKey(null);
    }
  };

  const handleClaimRow = async (bet: BetDTO) => {
    setBusyKey(bet.id);
    try {
      const isRefund = bet.poolState === "Cancelled";
      const walletClient = mode === "live" && contractsReady ? await getWalletClient() : null;
      if (walletClient && mode === "live" && contractsReady) {
        const hash = await executeClaimSingle({
          walletClient,
          chainId,
          poolAddress: bet.poolAddress as `0x${string}`,
          poolType: bet.poolType,
          isRefund,
        });
        await triggerIndexerSync();
        await refreshUser();
        notify(
          `${isRefund ? "Refund" : "Payout"} claimed for ${bet.ticker} (${hash.slice(0, 10)}...).`,
          "success"
        );
      } else {
        if (bet.settlementSymbol === "USDC") {
          updateDemoBalances({
            usdc: isRefund ? bet.amount : bet.estimatedPayout,
          });
        } else {
          updateDemoBalances({
            kyro: isRefund ? bet.amount : bet.estimatedPayout,
          });
        }
        setClaimedIds((prev) => {
          const next = new Set(prev);
          next.add(bet.id);
          return next;
        });
        notify(
          `Preview ${isRefund ? "refund" : "payout"} claimed for ${bet.ticker}.`,
          "success"
        );
      }
    } catch (err) {
      notify(formatShortError(err), "error");
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Batch Claim */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-bold leading-tight tracking-[-0.02em] text-[#F3F6F9]">
            Closed Pools &amp; Claims
          </h1>
          <p className="mt-1 text-sm text-[#A5B4C8]">
            Review settled outcomes, refunds, and claim all available payouts in one transaction.
          </p>
        </div>

        <button
          type="button"
          disabled={claimableRows.length === 0 || busyKey !== null}
          onClick={() => void handleClaimAll()}
          className="kyro-btn-primary"
        >
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          <span>
            {busyKey === "all"
              ? "Claiming all..."
              : `Claim All (${claimableRows.length})`}
          </span>
        </button>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Won"
          value={formatUsdc(summary.totalWonUsdc)}
          hint="Settled USDC payouts"
          icon={<Trophy className="h-4 w-4" aria-hidden="true" />}
        />
        <StatCard
          label="Claimable USDC"
          value={formatUsdc(summary.claimableUsdc)}
          accent="emerald"
          hint={`${claimableRows.length} claim(s) ready`}
          icon={<Coins className="h-4 w-4" aria-hidden="true" />}
        />
        <StatCard
          label="Claimable $KYRO Bonus"
          value={formatKyro(summary.claimableKyroBonus, { decimals: 0 })}
          accent="emerald"
          hint="Claim or 2x lock on Rewards"
          icon={<Sparkles className="h-4 w-4" aria-hidden="true" />}
        />
        <StatCard
          label="Refunded"
          value={formatUsdc(summary.refundedUsdc)}
          hint="Cancelled / stale pools"
          icon={<Undo2 className="h-4 w-4" aria-hidden="true" />}
        />
      </div>

      {/* Settled Table */}
      {settledBets.length === 0 ? (
        <div className="kyro-card p-8 text-center">
          <p className="text-base font-semibold text-[#F3F6F9]">
            No closed pools yet
          </p>
          <p className="mt-1 text-sm text-[#A5B4C8]">
            Once earnings pools settle after the 24-hour dispute window, your results appear here.
          </p>
          <Link href="/pools" className="kyro-btn-primary mt-4">
            Browse Open Pools
          </Link>
        </div>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-label="Closed pools results table"
          className="table-wrapper"
        >
          <table
            style={
              {
                "--label-2": '"Outcome"',
                "--label-3": '"Your Bet"',
                "--label-4": '"Payout"',
                "--label-5": '"Status"',
                "--label-6": '"Action"',
              } as React.CSSProperties
            }
          >
            <thead>
              <tr>
                <th>Pool</th>
                <th>Outcome</th>
                <th>Your Bet</th>
                <th>Payout</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {settledBets.map((bet) => {
                const isCancelled = bet.poolState === "Cancelled";
                const won =
                  !isCancelled &&
                  ((bet.isBeat && bet.finalOutcome === "Beat") ||
                    (!bet.isBeat && bet.finalOutcome === "Miss"));
                const alreadyClaimed = bet.claimed || claimedIds.has(bet.id);
                const canClaim = bet.claimable && !alreadyClaimed;

                return (
                  <tr key={bet.id}>
                    <th>
                      <Link
                        href={`/pools/${bet.poolAddress}`}
                        className="text-[#F3F6F9] hover:text-[#5CE08B]"
                      >
                        {bet.ticker}
                      </Link>
                      <span className="ml-2 text-xs font-normal text-[#8A9AB0]">
                        {bet.company}
                      </span>
                    </th>
                    <td>
                      {isCancelled ? (
                        <StatusPill tone="default">Refunded</StatusPill>
                      ) : (
                        <OutcomeBadge outcome={bet.finalOutcome} />
                      )}
                    </td>
                    <td>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs tabular-nums text-[#F3F6F9]">
                          {bet.amount.toLocaleString()} {bet.settlementSymbol}
                        </span>
                        <span className="text-xs font-semibold uppercase text-[#8A9AB0]">
                          {bet.isBeat ? "BEAT" : "MISS"}
                        </span>
                      </div>
                    </td>
                    <td className="font-mono tabular-nums">
                      {isCancelled ? (
                        <span className="text-[#F3F6F9]">
                          {bet.amount.toFixed(2)} {bet.settlementSymbol}
                        </span>
                      ) : won ? (
                        <span className="text-[#5CE08B]">
                          +{bet.estimatedPayout.toFixed(2)} {bet.settlementSymbol}
                        </span>
                      ) : (
                        <span className="text-[#8A9AB0]">0.00 {bet.settlementSymbol}</span>
                      )}
                    </td>
                    <td>
                      {alreadyClaimed ? (
                        <StatusPill tone="default">Claimed</StatusPill>
                      ) : canClaim ? (
                        <StatusPill tone="emerald">Ready</StatusPill>
                      ) : (
                        <StatusPill tone="default">Settled</StatusPill>
                      )}
                    </td>
                    <td>
                      {canClaim ? (
                        <button
                          type="button"
                          disabled={busyKey !== null}
                          onClick={() => void handleClaimRow(bet)}
                          className="kyro-btn-primary min-h-[36px] px-3 text-xs"
                        >
                          {busyKey === bet.id
                            ? "Claiming..."
                            : isCancelled
                              ? "Claim Refund"
                              : "Claim"}
                        </button>
                      ) : (
                        <Link
                          href={`/pools/${bet.poolAddress}`}
                          className="text-xs font-semibold text-[#A5B4C8] hover:text-[#F3F6F9]"
                        >
                          Details
                        </Link>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {summary.claimableKyroBonus > 0 ? (
        <div className="kyro-card-accent flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <p className="text-sm font-semibold text-[#F3F6F9]">
              You have {formatKyro(summary.claimableKyroBonus, { decimals: 0 })} bonus back ready
            </p>
            <p className="mt-0.5 text-[13px] text-[#A5B4C8]">
              Claim instantly on Rewards or lock for 4 weeks to double your base tier bonus.
            </p>
          </div>
          <Link href="/rewards" className="kyro-btn-secondary">
            Open Rewards
          </Link>
        </div>
      ) : null}
    </div>
  );
}
