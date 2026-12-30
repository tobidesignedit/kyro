"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  MIN_BET_USDC,
  MIN_TOKEN_POOL_BET_KYRO,
  calculateEffectiveFeeBps,
  DEFAULT_TRADE_AMOUNT,
  estimatePayoutPerUnit,
  formatUsdc,
  validateTradeAmount,
  type PoolDTO,
} from "@kyro/shared";
import { clsx } from "clsx";
import { Sparkles, TrendingDown, TrendingUp } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { getPoolCurrencyLabel, getPoolDisplayTitle } from "@/lib/pools/format";
import { useKyroAuth } from "@/lib/web3/auth-context";
import {
  executePlaceBet,
  formatShortError,
  triggerIndexerSync,
  type FundingAsset,
} from "@/lib/web3/contracts";

const ETH_USD_PREVIEW_RATE = 3_000;

export interface BetSlipDialogProps {
  pool: PoolDTO | null;
  initialSide: "beat" | "miss";
  open: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export function BetSlipDialog({
  pool,
  initialSide,
  open,
  onClose,
  onSuccess,
}: BetSlipDialogProps) {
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

  const [side, setSide] = useState<"beat" | "miss">(initialSide);
  const [asset, setAsset] = useState<FundingAsset>(
    pool?.poolType === "token" ? "KYRO" : "USDC"
  );
  const [amountRaw, setAmountRaw] = useState(DEFAULT_TRADE_AMOUNT);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setSide(initialSide);
  }, [initialSide, open]);

  useEffect(() => {
    if (!pool) return;
    if (pool.poolType === "token") {
      setAsset("KYRO");
    } else {
      setAsset("USDC");
    }
    setAmountRaw(DEFAULT_TRADE_AMOUNT);
  }, [pool?.address, pool?.poolType]);

  const balances = userDashboard?.balances ?? {
    eth: 0,
    usdc: 0,
    usdt: 0,
    kyro: 0,
  };

  const amountNum = Number(amountRaw);
  const validNum = Number.isFinite(amountNum) && amountNum > 0 ? amountNum : 0;

  const effectiveUnitAmount = useMemo(() => {
    if (!pool) return 0;
    if (pool.poolType === "token") return validNum;
    if (asset === "ETH") return validNum * ETH_USD_PREVIEW_RATE;
    return validNum; // USDC / USDT 1:1 preview peg
  }, [asset, pool, validNum]);

  const tierDiscountBps = tierProfile?.feeDiscountBps ?? 0;
  const maxBetUsdc = tierProfile?.maxBetUsdc ?? 500;
  const effectiveFeeBps = pool
    ? calculateEffectiveFeeBps(pool.protocolFeeBps, tierDiscountBps)
    : 250;

  const payoutPerUnit = useMemo(() => {
    if (!pool) return 1;
    const isBeat = side === "beat";
    const beatTotal = pool.beatTotal + (isBeat ? effectiveUnitAmount : 0);
    const missTotal = pool.missTotal + (!isBeat ? effectiveUnitAmount : 0);
    return estimatePayoutPerUnit(
      isBeat,
      beatTotal,
      missTotal,
      pool.protocolFeeBps,
      tierDiscountBps,
      pool.poolType === "token" ? pool.boostedPrizePool : 0
    );
  }, [pool, side, effectiveUnitAmount, tierDiscountBps]);

  const estimatedPayout = effectiveUnitAmount * payoutPerUnit;
  const estimatedNetProfit = Math.max(0, estimatedPayout - effectiveUnitAmount);
  const convictionBps = tierProfile?.convictionMultiplierBps ?? 0;
  const bonusBackBps = tierProfile?.bonusBackBps ?? 500;

  if (!pool) return null;

  const isTokenPool = pool.poolType === "token";
  const minBet = isTokenPool ? pool.minBet || MIN_TOKEN_POOL_BET_KYRO : pool.minBet || MIN_BET_USDC;
  const assetOptions: FundingAsset[] = isTokenPool ? ["KYRO"] : ["USDC", "USDT", "ETH"];
  const assetBalance =
    asset === "USDC"
      ? balances.usdc
      : asset === "USDT"
        ? balances.usdt
        : asset === "ETH"
          ? balances.eth
          : balances.kyro;
  const balanceKnown = isConnected && Boolean(userDashboard?.balances);
  const amountIssue = validateTradeAmount(
    amountRaw,
    assetBalance,
    balanceKnown
  );

  const quickChips = isTokenPool
    ? [
        { label: "250", val: "250" },
        { label: "500", val: "500" },
        { label: "1,000", val: "1000" },
        { label: "MAX", val: String(Math.min(Math.floor(assetBalance), 10000)) },
      ]
    : asset === "ETH"
      ? [
          { label: "0.02", val: "0.02" },
          { label: "0.05", val: "0.05" },
          { label: "0.1", val: "0.1" },
          {
            label: "MAX",
            val: String(
              +(Math.min(assetBalance, maxBetUsdc / ETH_USD_PREVIEW_RATE)).toFixed(4)
            ),
          },
        ]
      : [
          { label: "$25", val: "25" },
          { label: "$100", val: "100" },
          { label: "$250", val: "250" },
          { label: "MAX", val: String(Math.min(Math.floor(assetBalance), maxBetUsdc)) },
        ];

  const exceedsMaxBet = !isTokenPool && effectiveUnitAmount > maxBetUsdc;
  const belowMinBet = effectiveUnitAmount > 0 && effectiveUnitAmount < minBet;
  const insufficientBalance = balanceKnown && validNum > assetBalance;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConnected || !address) {
      onClose();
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
    if (validNum <= 0 || belowMinBet || exceedsMaxBet || insufficientBalance) {
      return;
    }

    setSubmitting(true);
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
        fundingAsset: asset,
        amountInput: validNum,
      });
      await triggerIndexerSync();
      await refreshUser();
      notify(
        `Placed ${side.toUpperCase()} position on ${pool.ticker} (${hash.slice(0, 10)}...).`,
        "success"
      );
      onSuccess?.();
      onClose();
    } catch (err) {
      notify(formatShortError(err), "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      id="kyro-betslip-dialog"
      title={getPoolDisplayTitle(pool)}
      description={`${pool.company} · ${pool.quarterLabel} · Consensus EPS ${pool.consensusEps}`}
      maxWidthClass="w-[min(480px,calc(100vw-24px))]"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Outcome toggle */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setSide("beat")}
            aria-pressed={side === "beat"}
            className={clsx(
              "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[10px] border text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#E2E8F0]",
              side === "beat"
                ? "border-[rgba(34,181,91,0.65)] bg-[rgba(34,181,91,0.22)] text-[#5CE08B]"
                : "border-[rgba(255,255,255,0.08)] bg-[#151B22] text-[#A5B4C8] hover:border-[rgba(34,181,91,0.40)] hover:text-[#5CE08B]"
            )}
          >
            <TrendingUp className="h-4 w-4" aria-hidden="true" />
            <span>BEAT · {getPoolCurrencyLabel(pool)}</span>
          </button>
          <button
            type="button"
            onClick={() => setSide("miss")}
            aria-pressed={side === "miss"}
            className={clsx(
              "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[10px] border text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#E2E8F0]",
              side === "miss"
                ? "border-[rgba(220,38,38,0.65)] bg-[rgba(220,38,38,0.22)] text-[#F87171]"
                : "border-[rgba(255,255,255,0.08)] bg-[#151B22] text-[#A5B4C8] hover:border-[rgba(220,38,38,0.40)] hover:text-[#F87171]"
            )}
          >
            <TrendingDown className="h-4 w-4" aria-hidden="true" />
            <span>MISS · {getPoolCurrencyLabel(pool)}</span>
          </button>
        </div>

        {/* Funding currency selector */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="font-semibold uppercase tracking-[0.04em] text-[#A5B4C8]">
              Pay with
            </span>
            <span className="font-mono tabular-nums text-[#8A9AB0]">
              Balance: {asset === "ETH" ? assetBalance.toFixed(4) : assetBalance.toLocaleString()} {asset}
            </span>
          </div>
          <div className={clsx("grid gap-2", assetOptions.length === 1 ? "grid-cols-1" : "grid-cols-3")}>
            {assetOptions.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => {
                  setAsset(item);
                  setAmountRaw(DEFAULT_TRADE_AMOUNT);
                }}
                aria-pressed={asset === item}
                className={clsx(
                  "min-h-[44px] rounded-[10px] border text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#E2E8F0]",
                  asset === item
                    ? "border-[var(--border-strong)] bg-[var(--bg-hover)] text-[var(--text-primary)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                )}
              >
                {item}
                {item === "USDT" || item === "ETH" ? " (auto-swap)" : ""}
              </button>
            ))}
          </div>
        </div>

        {/* Amount input & quick chips */}
        <div>
          <label
            htmlFor="betslip-amount"
            className="mb-1.5 flex items-center justify-between text-xs"
          >
            <span className="font-semibold uppercase tracking-[0.04em] text-[#A5B4C8]">
              Amount ({asset})
            </span>
            {!isTokenPool ? (
              <span className="font-mono tabular-nums text-[#8A9AB0]">
                Tier max: {formatUsdc(maxBetUsdc, { decimals: 0 })}
              </span>
            ) : (
              <span className="font-mono tabular-nums text-[#8A9AB0]">
                Min: {minBet} KYRO
              </span>
            )}
          </label>
          <input
            id="betslip-amount"
            type="number"
            min="0"
            step="any"
            value={amountRaw}
            placeholder="Enter amount"
            onChange={(e) => setAmountRaw(e.target.value)}
            className="min-h-[44px] w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3.5 font-mono text-base font-medium tabular-nums text-[#F3F6F9] focus:border-[#E2E8F0]"
          />
          <div className="mt-2 grid grid-cols-4 gap-2">
            {quickChips.map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => setAmountRaw(chip.val)}
                className="min-h-[44px] rounded-[8px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] font-mono text-xs font-medium text-[#A5B4C8] transition-colors hover:border-[rgba(255,255,255,0.14)] hover:bg-[#1B222C] hover:text-[#F3F6F9]"
              >
                {chip.label}
              </button>
            ))}
          </div>
          {belowMinBet ? (
            <p className="mt-2 text-xs text-[#F87171]">
              Minimum bet is {minBet} {pool.settlementSymbol}.
            </p>
          ) : null}
          {exceedsMaxBet ? (
            <p className="mt-2 text-xs text-[#F87171]">
              Exceeds your tier limit ({formatUsdc(maxBetUsdc, { decimals: 0 })} per pool).
            </p>
          ) : null}
          {insufficientBalance ? (
            <p className="mt-2 text-xs text-[#F87171]">
              Insufficient {asset} balance. Use Wallet faucet to top up.
            </p>
          ) : null}
          {amountIssue === "empty" ? (
            <p className="mt-2 text-xs text-[#8A9AB0]">Enter an amount to continue.</p>
          ) : amountIssue === "zero" ? (
            <p className="mt-2 text-xs text-[#F87171]">Amount must be greater than zero.</p>
          ) : amountIssue === "invalid" ? (
            <p className="mt-2 text-xs text-[#F87171]">Enter a valid amount.</p>
          ) : null}
        </div>

        {/* Payout breakdown */}
        <div className="space-y-2.5 rounded-[12px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] p-3.5 text-sm">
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
          <div className="space-y-1.5 border-t border-[rgba(255,255,255,0.08)] pt-2.5 text-xs">
            <div className="flex justify-between">
              <span className="text-[#A5B4C8]">Estimated payout</span>
              <span className="font-mono font-semibold tabular-nums text-[#F3F6F9]">
                {estimatedPayout.toFixed(2)} {pool.settlementSymbol}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#A5B4C8]">Estimated net profit</span>
              <span className="font-mono font-semibold tabular-nums text-[#F3F6F9]">
                +{estimatedNetProfit.toFixed(2)} {pool.settlementSymbol}
              </span>
            </div>
            <div className="flex justify-between">
              <Link
                href="/docs#fees"
                className="text-[#A5B4C8] underline decoration-white/25 underline-offset-2 hover:text-[#F3F6F9]"
              >
                Protocol fee {tierDiscountBps > 0 ? `(${tierProfile?.tierName} discount)` : ""}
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
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  $KYRO bonus back on profit
                </Link>
                <span className="font-mono font-semibold tabular-nums text-[#F3F6F9]">
                  {((bonusBackBps + convictionBps) / 100).toFixed(1)}%
                  {convictionBps > 0 ? " (incl. lock)" : ""}
                </span>
              </div>
            ) : null}
          </div>
        </div>

        {mode === "preview" ? (
          <p className="text-[12px] text-[#F4C46B]">
            Smart contracts are not yet deployed on this network. Live betting is disabled.
          </p>
        ) : null}

        <button
          type="submit"
          disabled={
            submitting ||
            amountIssue !== null ||
            (isConnected && (belowMinBet || exceedsMaxBet || insufficientBalance))
          }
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
            ? "Sign in to place bet"
            : submitting
              ? "Confirming..."
              : `Confirm ${side.toUpperCase()} · ${validNum || 0} ${asset}`}
        </button>
      </form>
    </Dialog>
  );
}
