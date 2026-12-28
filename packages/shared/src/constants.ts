export const BRAND = {
  name: "kyro",
  tagline: "Tokenized-Stock Earnings Prediction Market on Robinhood Chain",
  tokenSymbol: "KYRO",
  tokenName: "Kyro",
  totalSupply: "100000000",
  totalSupplyWei: 100_000_000n * 10n ** 18n,
} as const;

export const BPS_DENOMINATOR = 10_000;
export const USDC_DECIMALS = 6;
export const USDT_DECIMALS = 6;
export const KYRO_DECIMALS = 18;
export const ETH_DECIMALS = 18;

export const USDC_UNIT = 10n ** BigInt(USDC_DECIMALS);
export const KYRO_UNIT = 10n ** BigInt(KYRO_DECIMALS);

export const DEFAULT_KYRO_PER_USDC = 10;
export const DEFAULT_KYRO_PER_USDC_WEI = BigInt(DEFAULT_KYRO_PER_USDC) * KYRO_UNIT;

/** Protocol settings mirrored from Solidity contracts */
export const PROTOCOL_FEE_BPS = 250;
export const MAX_PROTOCOL_FEE_BPS = 300;
export const MIN_BET_USDC = 5;
export const MIN_SIDE_TOTAL_USDC = 50;
export const MIN_TOKEN_POOL_BET_KYRO = 50;
export const MIN_TOKEN_POOL_SIDE_TOTAL_KYRO = 500;
export const DISPUTE_WINDOW_SECONDS = 86_400; // 24 hours
export const DISPUTE_BOND_USDC = 250;
export const STALE_CANCEL_SECONDS = 604_800; // 7 days
export const LOCK_BEFORE_REPORT_SECONDS = 1_800; // 30 minutes
export const BONUS_LOCK_DAYS = 28; // 4 weeks
export const BONUS_LOCK_SECONDS = BONUS_LOCK_DAYS * 86_400;
export const BONUS_LOCK_MULTIPLIER = 2;
export const BONUS_LOCK_BOOST_BPS = 20_000;
export const CONVICTION_MIN_DAYS = 7;
export const CONVICTION_MIN_SECONDS = CONVICTION_MIN_DAYS * 86_400;
export const CONVICTION_CAP_BPS = 1_500; // +15%
export const CONVICTION_FULL_STAKE_KYRO = 10_000;
export const MARKET_CREATION_BOND_KYRO = 5_000;
export const APEX_CREATION_BOND_KYRO = 2_500;
export const CREATOR_FEE_SHARE_BPS = 2_000; // 20% of protocol fee
export const GOVERNOR_PROPOSAL_THRESHOLD_KYRO = 10_000;
export const GOVERNOR_VOTING_PERIOD_SECONDS = 5 * 86_400; // 5 days
export const GOVERNOR_TIMELOCK_SECONDS = 48 * 3_600; // 48 hours
export const GOVERNOR_QUORUM_PERCENT = 4;

export const POOL_STATES = [
  "Open",
  "Locked",
  "Resolving",
  "Settled",
  "Cancelled",
] as const;

export const POOL_OUTCOMES = ["None", "Beat", "Miss"] as const;

export const TIER_IDS = [1, 2, 3, 4] as const;
export type TierId = (typeof TIER_IDS)[number];

export interface TierDefinition {
  readonly id: TierId;
  readonly name: "Scout" | "Runner" | "Operator" | "Apex";
  readonly thresholdUsdc: number;
  readonly bonusBackBps: number;
  readonly feeDiscountBps: number;
  readonly maxBetUsdc: number;
  readonly earlyAccessSeconds: number;
  readonly earlyAccessLabel: string;
  readonly color: string;
  readonly accentColor: string;
  readonly badgeAsset: string;
  readonly lockedBadgeAsset: string;
  readonly badgeDescription: string;
  readonly perks: readonly string[];
}

export const TIERS: readonly TierDefinition[] = [
  {
    id: 1,
    name: "Scout",
    thresholdUsdc: 0,
    bonusBackBps: 500, // 5%
    feeDiscountBps: 0, // 0%
    maxBetUsdc: 500,
    earlyAccessSeconds: 0,
    earlyAccessLabel: "Public open",
    color: "#86AD8E",
    accentColor: "#86AD8E",
    badgeAsset: "/badges/scout.svg",
    lockedBadgeAsset: "/badges/scout-locked.svg",
    badgeDescription: "Hexagon outline with single chevron in muted sage.",
    perks: [
      "5% $KYRO bonus back on net winning profit",
      "Up to $500 max bet per pool",
      "Soulbound Scout ERC-721 badge",
    ],
  },
  {
    id: 2,
    name: "Runner",
    thresholdUsdc: 1_000,
    bonusBackBps: 700, // 7%
    feeDiscountBps: 1_000, // 10%
    maxBetUsdc: 2_500,
    earlyAccessSeconds: 0,
    earlyAccessLabel: "Public open",
    color: "#00C805",
    accentColor: "#00C805",
    badgeAsset: "/badges/runner.svg",
    lockedBadgeAsset: "/badges/runner-locked.svg",
    badgeDescription: "Filled emerald hexagon with dual chevrons.",
    perks: [
      "7% $KYRO bonus back on net winning profit",
      "10% protocol fee discount (2.25% effective)",
      "Up to $2,500 max bet per pool",
    ],
  },
  {
    id: 3,
    name: "Operator",
    thresholdUsdc: 10_000,
    bonusBackBps: 1_000, // 10%
    feeDiscountBps: 2_000, // 20%
    maxBetUsdc: 10_000,
    earlyAccessSeconds: 3_600, // 1 hour
    earlyAccessLabel: "1h early access",
    color: "#00C805",
    accentColor: "#B6FFB9",
    badgeAsset: "/badges/operator.svg",
    lockedBadgeAsset: "/badges/operator-locked.svg",
    badgeDescription: "Emerald hexagon etched with internal circuit traces.",
    perks: [
      "10% $KYRO bonus back on net winning profit",
      "20% protocol fee discount (2.00% effective)",
      "Up to $10,000 max bet per pool",
      "1-hour early access before public pool open",
      "Submit ticker suggestions to governance",
    ],
  },
  {
    id: 4,
    name: "Apex",
    thresholdUsdc: 50_000,
    bonusBackBps: 1_200, // 12%
    feeDiscountBps: 3_000, // 30%
    maxBetUsdc: 50_000,
    earlyAccessSeconds: 86_400, // 24 hours
    earlyAccessLabel: "24h early access",
    color: "#00C805",
    accentColor: "#FF3C7E",
    badgeAsset: "/badges/apex.svg",
    lockedBadgeAsset: "/badges/apex-locked.svg",
    badgeDescription: "Double-border emerald hexagon with rose apex crest.",
    perks: [
      "12% $KYRO bonus back on net winning profit",
      "30% protocol fee discount (1.75% effective)",
      "Up to $50,000 max bet per pool",
      "24-hour early access before public pool open",
      "50% reduced market creation bond (2,500 KYRO)",
      "Submit ticker suggestions to governance",
    ],
  },
] as const;

export const TIER_BY_ID: Record<TierId, TierDefinition> = {
  1: TIERS[0],
  2: TIERS[1],
  3: TIERS[2],
  4: TIERS[3],
};

export const SECTORS = [
  "Semiconductors",
  "Consumer Tech",
  "Automotive & AI",
  "Cloud & AI",
  "E-Commerce",
  "Social & AI",
  "Fintech",
  "Crypto",
  "Streaming",
  "Enterprise AI",
] as const;
