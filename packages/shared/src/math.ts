import {
  BONUS_LOCK_BOOST_BPS,
  BPS_DENOMINATOR,
  CONVICTION_CAP_BPS,
  CONVICTION_FULL_STAKE_KYRO,
  DEFAULT_KYRO_PER_USDC_WEI,
  KYRO_DECIMALS,
  PROTOCOL_FEE_BPS,
  TIERS,
  USDC_DECIMALS,
  type TierId,
} from "./constants";

const USDC_SCALE = 10n ** BigInt(USDC_DECIMALS);
const KYRO_SCALE = 10n ** BigInt(KYRO_DECIMALS);
const BPS_BIGINT = BigInt(BPS_DENOMINATOR);

export interface ParimutuelReturn {
  payout: bigint;
  grossProfit: bigint;
  fee: bigint;
  netProfit: bigint;
  boost: bigint;
}

export interface BonusBreakdown {
  profitKyro: bigint;
  baseBonusKyro: bigint;
  effectiveBaseBonusKyro: bigint;
  convictionBonusKyro: bigint;
  totalBonusKyro: bigint;
  lockBoostApplied: boolean;
}

export interface EffectiveTierResult {
  tier: TierId;
  isGranted: boolean;
  grantActive: boolean;
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.floor(value)));
}

/**
 * Computes the effective protocol fee in basis points after applying a tier discount.
 * Matches Solidity: `protocolFeeBps * (10_000 - tierDiscountBps) / 10_000`.
 */
export function calculateEffectiveFeeBps(
  baseFeeBps: number,
  tierDiscountBps: number
): number {
  const safeBase = Math.max(0, Math.floor(Number.isFinite(baseFeeBps) ? baseFeeBps : 0));
  const safeDiscount = clampInt(tierDiscountBps, 0, BPS_DENOMINATOR);
  return Math.floor((safeBase * (BPS_DENOMINATOR - safeDiscount)) / BPS_DENOMINATOR);
}

/**
 * Computes exact bigint parimutuel return using integer floor division matching `EarningsPool.sol` / `TokenPool.sol`.
 * All amounts must be in the same token base unit (e.g., 6-dec USDC or 18-dec KYRO).
 */
export function calculateParimutuelReturn(
  stake: bigint,
  winningTotal: bigint,
  losingTotal: bigint,
  effectiveFeeBps: number,
  boostAmount: bigint = 0n
): ParimutuelReturn {
  if (stake <= 0n || winningTotal <= 0n) {
    return {
      payout: 0n,
      grossProfit: 0n,
      fee: 0n,
      netProfit: 0n,
      boost: 0n,
    };
  }

  const safeLosing = losingTotal > 0n ? losingTotal : 0n;
  const safeBoostPool = boostAmount > 0n ? boostAmount : 0n;

  const grossProfit = (stake * safeLosing) / winningTotal;
  const safeFeeBps = BigInt(clampInt(effectiveFeeBps, 0, BPS_DENOMINATOR));
  const fee = (grossProfit * safeFeeBps) / BPS_BIGINT;
  const netProfit = grossProfit - fee;
  const boost = safeBoostPool > 0n ? (stake * safeBoostPool) / winningTotal : 0n;
  const payout = stake + netProfit + boost;

  return {
    payout,
    grossProfit,
    fee,
    netProfit,
    boost,
  };
}

/**
 * Estimates marginal payout per 1 unit staked ("If you win, you get about X per 1 USDC").
 * Uses 6-decimal bigint math internally so quotes align with on-chain `quotePayoutPerUsdc`.
 */
export function estimatePayoutPerUnit(
  isBeat: boolean,
  beatTotal: number,
  missTotal: number,
  baseFeeBps: number = PROTOCOL_FEE_BPS,
  tierDiscountBps: number = 0,
  boostAmount: number = 0
): number {
  const safeBeat = Number.isFinite(beatTotal) && beatTotal > 0 ? beatTotal : 0;
  const safeMiss = Number.isFinite(missTotal) && missTotal > 0 ? missTotal : 0;
  const safeBoost = Number.isFinite(boostAmount) && boostAmount > 0 ? boostAmount : 0;

  const stake = USDC_SCALE; // 1.000000 unit
  const beatMicro = BigInt(Math.round(safeBeat * 1_000_000));
  const missMicro = BigInt(Math.round(safeMiss * 1_000_000));
  const boostMicro = BigInt(Math.round(safeBoost * 1_000_000));

  const winningTotal = (isBeat ? beatMicro : missMicro) + stake;
  const losingTotal = isBeat ? missMicro : beatMicro;
  const effectiveFeeBps = calculateEffectiveFeeBps(baseFeeBps, tierDiscountBps);

  const result = calculateParimutuelReturn(
    stake,
    winningTotal,
    losingTotal,
    effectiveFeeBps,
    boostMicro
  );

  return Number(result.payout) / 1_000_000;
}

/**
 * Computes conviction multiplier bonus in basis points (0..maxBps, hard-capped at CONVICTION_CAP_BPS).
 * `activeLockedKyro` and `fullStake` must use the same unit (default `fullStake` is 10,000 KYRO in 18-dec wei).
 */
export function calculateConvictionMultiplierBps(
  activeLockedKyro: bigint,
  maxBps: number = CONVICTION_CAP_BPS,
  fullStake: bigint = BigInt(CONVICTION_FULL_STAKE_KYRO) * KYRO_SCALE
): number {
  if (activeLockedKyro <= 0n || fullStake <= 0n || maxBps <= 0) {
    return 0;
  }
  const cappedMax = clampInt(maxBps, 0, CONVICTION_CAP_BPS);
  const raw = (activeLockedKyro * BigInt(cappedMax)) / fullStake;
  return raw >= BigInt(cappedMax) ? cappedMax : Number(raw);
}

/**
 * Computes $KYRO bonus reward breakdown matching `RewardsManager.sol`.
 * - `netProfitUsdc`: 6-decimal USDC micro-units (must be > 0 to earn bonus).
 * - `tierBonusBps`: base tier bonus back in bps (500 / 700 / 1000 / 1200).
 * - `convictionBps`: active conviction lock multiplier in bps (0..1500).
 * - `lockFourWeeks`: multiplies ONLY base tier bonus by `lockBoostBps / 10_000` (default 2x).
 */
export function calculateBonusKyro(
  netProfitUsdc: bigint,
  tierBonusBps: number,
  convictionBps: number,
  lockFourWeeks: boolean,
  kyroPerUsdc: bigint = DEFAULT_KYRO_PER_USDC_WEI,
  lockBoostBps: number = BONUS_LOCK_BOOST_BPS
): BonusBreakdown {
  if (netProfitUsdc <= 0n || kyroPerUsdc <= 0n) {
    return {
      profitKyro: 0n,
      baseBonusKyro: 0n,
      effectiveBaseBonusKyro: 0n,
      convictionBonusKyro: 0n,
      totalBonusKyro: 0n,
      lockBoostApplied: false,
    };
  }

  const safeTierBps = BigInt(clampInt(tierBonusBps, 0, BPS_DENOMINATOR));
  const safeConvictionBps = BigInt(clampInt(convictionBps, 0, CONVICTION_CAP_BPS));
  const safeLockBoostBps = BigInt(Math.max(BPS_DENOMINATOR, Math.floor(lockBoostBps)));

  const profitKyro = (netProfitUsdc * kyroPerUsdc) / USDC_SCALE;
  const baseBonusKyro = (profitKyro * safeTierBps) / BPS_BIGINT;
  const convictionBonusKyro = (profitKyro * safeConvictionBps) / BPS_BIGINT;
  const effectiveBaseBonusKyro = lockFourWeeks
    ? (baseBonusKyro * safeLockBoostBps) / BPS_BIGINT
    : baseBonusKyro;

  return {
    profitKyro,
    baseBonusKyro,
    effectiveBaseBonusKyro,
    convictionBonusKyro,
    totalBonusKyro: effectiveBaseBonusKyro + convictionBonusKyro,
    lockBoostApplied: lockFourWeeks,
  };
}

/**
 * Determines the earned tier (1..4) from cumulative USDC wagered.
 * Passing `bigint` expects 6-decimal USDC micro-units; passing `number` expects human USDC dollars.
 */
export function getEarnedTierFromVolume(lifetimeWageredUsdc: number | bigint): TierId {
  let earned: TierId = 1;
  if (typeof lifetimeWageredUsdc === "bigint") {
    for (const tier of TIERS) {
      if (lifetimeWageredUsdc >= BigInt(tier.thresholdUsdc) * USDC_SCALE) {
        earned = tier.id;
      }
    }
    return earned;
  }

  const safeVolume =
    Number.isFinite(lifetimeWageredUsdc) && lifetimeWageredUsdc > 0
      ? lifetimeWageredUsdc
      : 0;
  for (const tier of TIERS) {
    if (safeVolume >= tier.thresholdUsdc) {
      earned = tier.id;
    }
  }
  return earned;
}

/**
 * Resolves effective tier between monotonic earned tier and optional team-granted tier.
 * Matches `TierRegistry.getEffectiveTier`: `max(earnedTier, activeGrantedTier)`.
 * Grants never lower an earned tier, and `isGranted` is true only while an active grant elevates the user.
 */
export function getEffectiveTier(
  earnedTier: TierId,
  grantedTier: TierId | 0,
  grantedExpiresAt: number,
  nowSec: number = Math.floor(Date.now() / 1000)
): EffectiveTierResult {
  const safeEarned = clampInt(earnedTier, 1, 4) as TierId;
  const safeGranted = clampInt(grantedTier, 0, 4) as TierId | 0;
  const grantActive =
    safeGranted > 0 && (grantedExpiresAt === 0 || grantedExpiresAt > nowSec);

  if (grantActive && safeGranted > safeEarned) {
    return {
      tier: safeGranted as TierId,
      isGranted: true,
      grantActive: true,
    };
  }

  return {
    tier: safeEarned,
    isGranted: false,
    grantActive,
  };
}

/**
 * Computes Beat side percentage share (0..100, rounded to 1 decimal place).
 * Returns 50 when both sides are empty.
 */
export function getBeatSharePct(
  beatTotal: number | bigint,
  missTotal: number | bigint
): number {
  if (typeof beatTotal === "bigint" || typeof missTotal === "bigint") {
    const b = BigInt(beatTotal);
    const m = BigInt(missTotal);
    const safeB = b > 0n ? b : 0n;
    const safeM = m > 0n ? m : 0n;
    const total = safeB + safeM;
    if (total === 0n) return 50;
    return Number((safeB * 1000n + total / 2n) / total) / 10;
  }

  const safeB = Number.isFinite(beatTotal) && beatTotal > 0 ? beatTotal : 0;
  const safeM = Number.isFinite(missTotal) && missTotal > 0 ? missTotal : 0;
  const total = safeB + safeM;
  if (total === 0) return 50;
  return Math.round((safeB / total) * 1000) / 10;
}

export interface FormatAmountOptions {
  decimals?: number;
  symbol?: boolean;
  compact?: boolean;
}

function toNumericUsdc(value: bigint | number): number {
  if (typeof value === "bigint") {
    return Number(value) / 1_000_000;
  }
  return Number.isFinite(value) ? value : 0;
}

function toNumericKyro(value: bigint | number): number {
  if (typeof value === "bigint") {
    const negative = value < 0n;
    const abs = negative ? -value : value;
    const whole = abs / KYRO_SCALE;
    const frac = (abs % KYRO_SCALE) / 10n ** 12n; // 6 decimal precision for display
    const num = Number(whole) + Number(frac) / 1_000_000;
    return negative ? -num : num;
  }
  return Number.isFinite(value) ? value : 0;
}

/**
 * Formats a USDC amount (`bigint` assumes 6 decimals; `number` assumes dollars).
 */
export function formatUsdc(
  value: bigint | number,
  options: number | FormatAmountOptions = {}
): string {
  const opts: FormatAmountOptions =
    typeof options === "number" ? { decimals: options } : options;
  const amount = toNumericUsdc(value);
  const symbol = opts.symbol ?? true;
  const compact = opts.compact ?? false;
  const maxDecimals = opts.decimals ?? (compact ? 1 : 2);
  const minDecimals = compact ? 0 : Math.min(2, maxDecimals);

  const formatted = new Intl.NumberFormat("en-US", {
    notation: compact ? "compact" : "standard",
    minimumFractionDigits: minDecimals,
    maximumFractionDigits: maxDecimals,
  }).format(Math.abs(amount));

  const sign = amount < 0 ? "-" : "";
  return symbol ? `${sign}$${formatted}` : `${sign}${formatted}`;
}

/**
 * Formats a $KYRO amount (`bigint` assumes 18 decimals; `number` assumes whole KYRO).
 */
export function formatKyro(
  value: bigint | number,
  options: number | FormatAmountOptions = {}
): string {
  const opts: FormatAmountOptions =
    typeof options === "number" ? { decimals: options } : options;
  const amount = toNumericKyro(value);
  const symbol = opts.symbol ?? true;
  const compact = opts.compact ?? false;
  const maxDecimals = opts.decimals ?? (compact ? 1 : 2);

  const formatted = new Intl.NumberFormat("en-US", {
    notation: compact ? "compact" : "standard",
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  }).format(amount);

  return symbol ? `${formatted} KYRO` : formatted;
}

/**
 * Truncates an EVM address for display (e.g., `0x71C9...3A9F`).
 */
export function formatAddress(address: string, chars: number = 4): string {
  if (!address) return "";
  const safeChars = Math.max(2, Math.floor(chars));
  if (address.length <= safeChars * 2 + 2) return address;
  return `${address.slice(0, safeChars + 2)}...${address.slice(-safeChars)}`;
}

/**
 * Formats a countdown timer from `nowSec` to `targetUnixSec`.
 */
export function formatCountdown(
  targetUnixSec: number,
  nowSec: number = Math.floor(Date.now() / 1000)
): string {
  if (!Number.isFinite(targetUnixSec)) return "—";
  const diff = Math.floor(targetUnixSec - nowSec);
  if (diff <= 0) return "Ended";

  const days = Math.floor(diff / 86_400);
  const hours = Math.floor((diff % 86_400) / 3_600);
  const minutes = Math.floor((diff % 3_600) / 60);
  const seconds = diff % 60;

  const pad = (n: number) => String(n).padStart(2, "0");

  if (days > 0) {
    return `${days}d ${pad(hours)}h ${pad(minutes)}m`;
  }
  if (hours > 0) {
    return `${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;
  }
  return `${pad(minutes)}m ${pad(seconds)}s`;
}
