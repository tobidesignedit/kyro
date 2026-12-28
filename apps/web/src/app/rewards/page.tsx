"use client";

import { getRpcUrlForChain } from "@/lib/web3/wagmi-config";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Coins,
  Flame,
  Gift,
  Lock,
  Sparkles,
  Vote,
  Zap,
} from "lucide-react";
import { createPublicClient, http } from "viem";
import {
  BONUS_LOCK_DAYS,
  PROTOCOL_FEE_BPS,
  TIERS,
  calculateEffectiveFeeBps,
  formatCountdown,
  formatKyro,
  formatUsdc,
  getChainById,
  getDeploymentByChainId,
  rewardsManagerAbi,
  type BonusDTO,
} from "@kyro/shared";
import { useKyroAuth } from "@/lib/web3/auth-context";
import { TierBadgeIcon } from "@/components/brand/TierBadgeIcon";

const TOKEN_USES = [
  {
    title: "Market Creation Bond",
    desc: "Post 5,000 KYRO (2,500 KYRO for Apex) to launch an earnings pool and earn 20% of protocol fees.",
    href: "/create",
    cta: "Launch Market",
    icon: Sparkles,
  },
  {
    title: "Conviction Multiplier",
    desc: "Lock $KYRO for 7+ days to stack up to +15% extra bonus-back on every winning prediction.",
    href: "/wallet",
    cta: "Manage Locks",
    icon: Zap,
  },
  {
    title: "Token-Only $KYRO Pools",
    desc: "Enter treasury-boosted earnings pools settled in $KYRO with pro-rata prize supplements.",
    href: "/pools?type=token",
    cta: "View $KYRO Pools",
    icon: Flame,
  },
  {
    title: "Protocol Governance",
    desc: "Vote on ticker listings, fee caps (<= 3%), and treasury allocations with a 48h timelock.",
    href: "/governance",
    cta: "Open Governance",
    icon: Vote,
  },
] as const;

export default function RewardsPage() {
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
    updateDemoBalances,
    contractsReady,
  } = useKyroAuth();

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [localStatusMap, setLocalStatusMap] = useState<
    Record<string, { status: BonusDTO["status"]; unlockTime?: number | null }>
  >({});

  const deployment = useMemo(() => getDeploymentByChainId(chainId), [chainId]);
  const chain = useMemo(() => getChainById(chainId), [chainId]);
  const isLiveTxReady = Boolean(contractsReady && mode === "live" && isConnected && deployment);
  const nowSec = Math.floor(Date.now() / 1000);

  const effectiveTier = tierProfile?.effectiveTier ?? 1;

  const bonuses = useMemo(() => {
    return (userDashboard?.bonuses ?? []).map((b) => {
      const override = localStatusMap[b.id];
      if (!override) return b;
      return {
        ...b,
        status: override.status,
        unlockTime: override.unlockTime !== undefined ? override.unlockTime : b.unlockTime,
      };
    });
  }, [userDashboard?.bonuses, localStatusMap]);

  const pendingBonuses = useMemo(
    () => bonuses.filter((b) => b.status === "pending"),
    [bonuses]
  );

  const maturedBonusLocks = useMemo(
    () =>
      bonuses.filter(
        (b) => b.status === "locked" && b.unlockTime !== null && b.unlockTime <= nowSec
      ),
    [bonuses, nowSec]
  );

  const totals = useMemo(() => {
    const instantTotal = pendingBonuses.reduce((s, b) => s + b.instantBonusKyro, 0);
    const lockedTotal = pendingBonuses.reduce((s, b) => s + b.lockedBonusKyro, 0);
    const maturedTotal = maturedBonusLocks.reduce((s, b) => s + b.lockedBonusKyro, 0);
    const lifetimeEarned = bonuses.reduce(
      (s, b) =>
        s +
        (b.status === "locked" || b.status === "lock_claimed"
          ? b.lockedBonusKyro
          : b.instantBonusKyro),
      0
    );
    return { instantTotal, lockedTotal, maturedTotal, lifetimeEarned };
  }, [pendingBonuses, maturedBonusLocks, bonuses]);

  const handleClaimOrLockBatch = async (lockFourWeeks: boolean) => {
    if (!isConnected) {
      openAuthModal();
      return;
    }
    if (pendingBonuses.length === 0) return;

    const actionKey = lockFourWeeks ? "batch-lock" : "batch-claim";
    setBusyAction(actionKey);
    try {
      if (isLiveTxReady && deployment && chain) {
        const walletClient = await getWalletClient();
        if (!walletClient?.account) throw new Error("Wallet signer unavailable.");
        const rpc = getRpcUrlForChain(chain.id);
        const publicClient = createPublicClient({ chain, transport: http(rpc) });

        for (const bonus of pendingBonuses) {
          const txHash = await walletClient.writeContract({
            address: deployment.rewardsManager,
            abi: rewardsManagerAbi,
            functionName: lockFourWeeks ? "lockBonusFourWeeks" : "claimBonusInstant",
            args: [bonus.poolAddress as `0x${string}`],
            account: walletClient.account,
            chain,
          });
          await publicClient.waitForTransactionReceipt({ hash: txHash });
        }
        await refreshUser();
        notify(
          lockFourWeeks
            ? `Locked ${pendingBonuses.length} bonus payout(s) for 4 weeks at 2x base rate.`
            : `Claimed ${formatKyro(totals.instantTotal)} instantly.`,
          "success"
        );
      } else {
        const unlockAt = nowSec + BONUS_LOCK_DAYS * 86_400;
        const updates: Record<string, { status: BonusDTO["status"]; unlockTime?: number | null }> = {};
        for (const bonus of pendingBonuses) {
          updates[bonus.id] = lockFourWeeks
            ? { status: "locked", unlockTime: unlockAt }
            : { status: "claimed", unlockTime: null };
        }
        setLocalStatusMap((prev) => ({ ...prev, ...updates }));
        if (!lockFourWeeks) {
          updateDemoBalances({ kyro: totals.instantTotal });
        }
        notify(
          lockFourWeeks
            ? `Preview: locked ${formatKyro(totals.lockedTotal)} for 28 days (2x base bonus).`
            : `Preview: claimed ${formatKyro(totals.instantTotal)} instantly.`,
          "success"
        );
      }
    } catch (err) {
      notify(err instanceof Error ? err.message.slice(0, 140) : "Reward action failed.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleSingleAction = async (bonus: BonusDTO, lockFourWeeks: boolean) => {
    if (!isConnected) {
      openAuthModal();
      return;
    }
    setBusyAction(`${bonus.id}-${lockFourWeeks ? "lock" : "claim"}`);
    try {
      if (isLiveTxReady && deployment && chain) {
        const walletClient = await getWalletClient();
        if (!walletClient?.account) throw new Error("Wallet signer unavailable.");
        const rpc = getRpcUrlForChain(chain.id);
        const publicClient = createPublicClient({ chain, transport: http(rpc) });

        const txHash = await walletClient.writeContract({
          address: deployment.rewardsManager,
          abi: rewardsManagerAbi,
          functionName: lockFourWeeks ? "lockBonusFourWeeks" : "claimBonusInstant",
          args: [bonus.poolAddress as `0x${string}`],
          account: walletClient.account,
          chain,
        });
        await publicClient.waitForTransactionReceipt({ hash: txHash });
        await refreshUser();
      } else {
        setLocalStatusMap((prev) => ({
          ...prev,
          [bonus.id]: lockFourWeeks
            ? { status: "locked", unlockTime: nowSec + BONUS_LOCK_DAYS * 86_400 }
            : { status: "claimed", unlockTime: null },
        }));
        if (!lockFourWeeks) {
          updateDemoBalances({ kyro: bonus.instantBonusKyro });
        }
      }
      notify(
        lockFourWeeks
          ? `Locked ${bonus.ticker} bonus for 4 weeks (${formatKyro(bonus.lockedBonusKyro)}).`
          : `Claimed ${formatKyro(bonus.instantBonusKyro)} from ${bonus.ticker}.`,
        "success"
      );
    } catch (err) {
      notify(err instanceof Error ? err.message.slice(0, 140) : "Action failed.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleClaimMatured = async (bonus: BonusDTO) => {
    setBusyAction(`matured-${bonus.id}`);
    try {
      if (isLiveTxReady && deployment && chain && bonus.lockId && /^\d+$/.test(bonus.lockId)) {
        const walletClient = await getWalletClient();
        if (!walletClient?.account) throw new Error("Wallet signer unavailable.");
        const rpc = getRpcUrlForChain(chain.id);
        const publicClient = createPublicClient({ chain, transport: http(rpc) });

        const txHash = await walletClient.writeContract({
          address: deployment.rewardsManager,
          abi: rewardsManagerAbi,
          functionName: "claimLockedBonus",
          args: [BigInt(bonus.lockId)],
          account: walletClient.account,
          chain,
        });
        await publicClient.waitForTransactionReceipt({ hash: txHash });
        await refreshUser();
      } else {
        setLocalStatusMap((prev) => ({
          ...prev,
          [bonus.id]: { status: "lock_claimed" },
        }));
        updateDemoBalances({ kyro: bonus.lockedBonusKyro });
      }
      notify(`Claimed matured ${formatKyro(bonus.lockedBonusKyro)} bonus.`, "success");
    } catch (err) {
      notify(err instanceof Error ? err.message.slice(0, 140) : "Claim failed.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#7A899E]">
            Bonus Back & Token Utility
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-[-0.02em] text-[#F3F6F9] sm:text-3xl">
            $KYRO Rewards
          </h1>
          <p className="mt-1.5 text-sm text-[#94A3B8]">
            Earn bonus-back on every winning net profit. Claim immediately or lock for 4 weeks to double your base tier bonus.
          </p>
        </div>

        <Link href="/tiers" className="kyro-btn-secondary shrink-0">
          Compare All Tiers
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      {/* Hero Claimable Panel */}
      <section className="kyro-card-accent mt-6 p-6" aria-labelledby="claimable-heading">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Gift className="h-4 w-4 text-[#00C805]" aria-hidden="true" />
              <span id="claimable-heading" className="text-xs font-semibold uppercase tracking-[0.05em] text-[#7A899E]">
                Claimable $KYRO Bonus
              </span>
              {tierProfile && (
                <span className="kyro-chip font-mono text-[11px] text-[#00C805]">
                  {tierProfile.tierName} · {(tierProfile.bonusBackBps / 100).toFixed(0)}% base
                  {tierProfile.convictionMultiplierBps > 0
                    ? ` + ${(tierProfile.convictionMultiplierBps / 100).toFixed(2)}% lock`
                    : ""}
                </span>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-baseline gap-x-6 gap-y-2">
              <div>
                <p className="text-xs text-[#7A899E]">Instant Claim</p>
                <p className="font-mono text-3xl font-semibold text-[#F3F6F9] tabular-nums">
                  {formatKyro(totals.instantTotal)}
                </p>
              </div>
              <div className="border-l border-[rgba(255,255,255,0.12)] pl-6">
                <p className="text-xs text-[#00C805]">If Locked 4 Weeks (2x Base)</p>
                <p className="font-mono text-3xl font-semibold text-[#00C805] tabular-nums">
                  {formatKyro(totals.lockedTotal)}
                </p>
              </div>
            </div>

            <p className="mt-3 text-xs text-[#7A899E]">
              2x lock multiplier doubles your base tier bonus. Conviction boost is always added on top. Refunds never generate bonus rewards.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row lg:shrink-0">
            <button
              type="button"
              disabled={pendingBonuses.length === 0 || busyAction !== null}
              onClick={() => handleClaimOrLockBatch(false)}
              className="kyro-btn-secondary min-w-[170px]"
            >
              <Coins className="h-4 w-4" aria-hidden="true" />
              {busyAction === "batch-claim" ? "Claiming..." : "Claim Now"}
            </button>
            <button
              type="button"
              disabled={pendingBonuses.length === 0 || busyAction !== null}
              onClick={() => handleClaimOrLockBatch(true)}
              className="kyro-btn-primary min-w-[210px]"
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              {busyAction === "batch-lock" ? "Locking..." : "Lock 4 Weeks (2x Bonus)"}
            </button>
          </div>
        </div>

        <div className="mt-5 grid gap-3 border-t border-[rgba(255,255,255,0.08)] pt-4 sm:grid-cols-3">
          <div className="rounded-[10px] bg-[#151B22] px-4 py-3">
            <p className="text-xs text-[#7A899E]">Pending Winning Pools</p>
            <p className="mt-1 font-mono text-lg font-semibold text-[#F3F6F9] tabular-nums">
              {pendingBonuses.length}
            </p>
          </div>
          <div className="rounded-[10px] bg-[#151B22] px-4 py-3">
            <p className="text-xs text-[#7A899E]">Matured 4-Week Locks</p>
            <p className="mt-1 font-mono text-lg font-semibold text-[#00C805] tabular-nums">
              {formatKyro(totals.maturedTotal)}
            </p>
          </div>
          <div className="rounded-[10px] bg-[#151B22] px-4 py-3">
            <p className="text-xs text-[#7A899E]">Lifetime Bonus Earned</p>
            <p className="mt-1 font-mono text-lg font-semibold text-[#F3F6F9] tabular-nums">
              {formatKyro(totals.lifetimeEarned)}
            </p>
          </div>
        </div>
      </section>

      {/* Full 4-Tier Ladder */}
      <section className="mt-10" aria-labelledby="tier-ladder-heading">
        <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="tier-ladder-heading" className="text-lg font-semibold tracking-[-0.01em] text-[#F3F6F9]">
              Tier Ladder
            </h2>
            <p className="text-sm text-[#94A3B8]">
              Earned tiers rise monotonically with cumulative wagered volume and never drop.
            </p>
          </div>
          <span className="font-mono text-xs text-[#7A899E] tabular-nums">
            Lifetime wagered: {formatUsdc(tierProfile?.lifetimeWageredUsdc ?? 0)}
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {TIERS.map((tier) => {
            const isCurrent = tier.id === effectiveTier;
            const isUnlocked = tier.id <= effectiveTier;
            const isGrantedHere = Boolean(tierProfile?.isGranted && isCurrent);
            const effFeePct = (
              calculateEffectiveFeeBps(PROTOCOL_FEE_BPS, tier.feeDiscountBps) / 100
            ).toFixed(2);

            return (
              <div
                key={tier.id}
                className={
                  isCurrent
                    ? "kyro-card-accent flex flex-col p-5"
                    : "kyro-card flex flex-col p-5"
                }
              >
                <div className="flex items-start justify-between gap-2">
                  <TierBadgeIcon
                    tier={tier.id}
                    size={48}
                    locked={!isUnlocked}
                    isTeamGranted={isGrantedHere}
                  />
                  {isCurrent && (
                    <span className="rounded-full border border-[rgba(0,200,5,0.32)] bg-[rgba(0,200,5,0.12)] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#00C805]">
                      Current
                    </span>
                  )}
                  {!isUnlocked && (
                    <span className="kyro-chip text-[11px] text-[#7A899E]">Locked</span>
                  )}
                </div>

                <h3 className="mt-3 text-base font-semibold text-[#F3F6F9]">
                  Tier {tier.id} · {tier.name}
                </h3>
                <p className="font-mono text-xs text-[#7A899E] tabular-nums">
                  {tier.thresholdUsdc === 0
                    ? "Starting tier ($0)"
                    : `${formatUsdc(tier.thresholdUsdc, { decimals: 0 })} wagered`}
                </p>

                <dl className="mt-4 space-y-2 border-t border-[rgba(255,255,255,0.08)] pt-3 text-xs">
                  <div className="flex items-center justify-between">
                    <dt className="text-[#94A3B8]">Bonus back</dt>
                    <dd className="font-mono font-semibold text-[#00C805] tabular-nums">
                      {(tier.bonusBackBps / 100).toFixed(0)}%
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-[#94A3B8]">Fee discount</dt>
                    <dd className="font-mono text-[#F3F6F9] tabular-nums">
                      {(tier.feeDiscountBps / 100).toFixed(0)}% ({effFeePct}%)
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-[#94A3B8]">Max bet</dt>
                    <dd className="font-mono text-[#F3F6F9] tabular-nums">
                      {formatUsdc(tier.maxBetUsdc, { decimals: 0 })}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-[#94A3B8]">Early access</dt>
                    <dd className="font-mono text-[#F3F6F9] tabular-nums">
                      {tier.earlyAccessLabel}
                    </dd>
                  </div>
                </dl>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4 Optional Token Uses */}
      <section className="mt-10" aria-labelledby="uses-heading">
        <h2 id="uses-heading" className="mb-4 text-lg font-semibold tracking-[-0.01em] text-[#F3F6F9]">
          Optional $KYRO Token Uses
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {TOKEN_USES.map(({ title, desc, href, cta, icon: Icon }) => (
            <Link
              key={title}
              href={href}
              className="kyro-card group flex flex-col justify-between p-5 hover:border-[rgba(255,255,255,0.16)] hover:bg-[#151B22]"
            >
              <div>
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-[rgba(0,200,5,0.28)] bg-[rgba(0,200,5,0.1)] text-[#00C805]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="mt-3 text-sm font-semibold text-[#F3F6F9]">{title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#94A3B8]">{desc}</p>
              </div>
              <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#00C805]">
                {cta}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Reward History Table */}
      <section className="mt-10" aria-labelledby="history-heading">
        <h2 id="history-heading" className="mb-3 text-lg font-semibold tracking-[-0.01em] text-[#F3F6F9]">
          Reward History
        </h2>

        {bonuses.length === 0 ? (
          <div className="kyro-card p-6 text-center">
            <p className="text-sm text-[#94A3B8]">
              {isConnected
                ? "Win a settled earnings pool to earn $KYRO bonus-back rewards."
                : "Connect your wallet to inspect claimable bonuses and history."}
            </p>
            <div className="mt-3 flex justify-center gap-2">
              {!isConnected && (
                <button type="button" onClick={openAuthModal} className="kyro-btn-primary">
                  Connect Wallet
                </button>
              )}
              <Link href="/pools" className="kyro-btn-secondary">
                Explore Pools
              </Link>
            </div>
          </div>
        ) : (
          <div className="table-wrapper" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th scope="col">Pool</th>
                  <th scope="col">Net Profit</th>
                  <th scope="col">Tier + Lock %</th>
                  <th scope="col">Instant</th>
                  <th scope="col">4w Locked (2x)</th>
                  <th scope="col">Status</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {bonuses.map((bonus) => {
                  const matured =
                    bonus.status === "locked" &&
                    bonus.unlockTime !== null &&
                    nowSec >= bonus.unlockTime;
                  return (
                    <tr
                      key={bonus.id}
                      style={
                        {
                          "--label-2": '"Net Profit"',
                          "--label-3": '"Tier + Lock %"',
                          "--label-4": '"Instant"',
                          "--label-5": '"4w Locked (2x)"',
                          "--label-6": '"Status"',
                          "--label-7": '"Action"',
                        } as React.CSSProperties
                      }
                    >
                      <th scope="row">
                        <Link
                          href={`/pools/${bonus.poolAddress}`}
                          className="font-mono text-sm font-semibold text-[#F3F6F9] hover:text-[#00C805]"
                        >
                          {bonus.ticker}
                        </Link>
                      </th>
                      <td className="font-mono text-sm text-[#F3F6F9] tabular-nums">
                        {formatUsdc(bonus.netProfitUsdc, { symbol: false })} USDC
                      </td>
                      <td className="font-mono text-xs text-[#94A3B8] tabular-nums">
                        {(bonus.tierBonusBps / 100).toFixed(0)}% + {(bonus.convictionBps / 100).toFixed(2)}%
                      </td>
                      <td className="font-mono text-sm text-[#F3F6F9] tabular-nums">
                        {formatKyro(bonus.instantBonusKyro)}
                      </td>
                      <td className="font-mono text-sm text-[#00C805] tabular-nums">
                        {formatKyro(bonus.lockedBonusKyro)}
                      </td>
                      <td>
                        {bonus.status === "pending" && (
                          <span className="rounded-full border border-[rgba(245,158,11,0.32)] bg-[rgba(245,158,11,0.12)] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#F59E0B]">
                            Pending
                          </span>
                        )}
                        {bonus.status === "claimed" && (
                          <span className="kyro-chip text-[11px] text-[#94A3B8]">Claimed</span>
                        )}
                        {bonus.status === "locked" && (
                          <span className="rounded-full border border-[rgba(56,189,248,0.32)] bg-[rgba(56,189,248,0.12)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#38BDF8] tabular-nums">
                            {matured
                              ? "Matured"
                              : bonus.unlockTime
                                ? formatCountdown(bonus.unlockTime, nowSec)
                                : "Locked"}
                          </span>
                        )}
                        {bonus.status === "lock_claimed" && (
                          <span className="rounded-full border border-[rgba(0,200,5,0.32)] bg-[rgba(0,200,5,0.12)] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#00C805]">
                            2x Claimed
                          </span>
                        )}
                      </td>
                      <td>
                        {bonus.status === "pending" ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={busyAction !== null}
                              onClick={() => handleSingleAction(bonus, false)}
                              className="kyro-btn-secondary min-h-[34px] px-2.5 text-xs"
                            >
                              Claim
                            </button>
                            <button
                              type="button"
                              disabled={busyAction !== null}
                              onClick={() => handleSingleAction(bonus, true)}
                              className="kyro-btn-primary min-h-[34px] px-2.5 text-xs"
                            >
                              Lock 2x
                            </button>
                          </div>
                        ) : matured ? (
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() => handleClaimMatured(bonus)}
                            className="kyro-btn-primary min-h-[34px] px-2.5 text-xs"
                          >
                            Claim 2x
                          </button>
                        ) : (
                          <span className="text-xs text-[#7A899E]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
