import type { TierId } from "./constants";

export type PoolState =
  | "Open"
  | "Locked"
  | "Resolving"
  | "Settled"
  | "Cancelled";

export type PoolOutcome = "None" | "Beat" | "Miss";

export type PoolType = "standard" | "token";

export interface PoolQuoteDTO {
  beatPayoutPerUnit: number;
  missPayoutPerUnit: number;
  effectiveFeeBps: number;
  tierId: TierId;
}

export interface PoolDTO {
  address: string;
  ticker: string;
  company: string;
  sector: string;
  quarterLabel: string;
  poolType: PoolType;
  settlementToken: string;
  settlementSymbol: "USDC" | "KYRO";
  reportTime: number; // unix sec
  lockTime: number; // unix sec
  publicOpenTime: number; // unix sec
  earlyAccessLabel: string | null;
  dataSource: string;
  consensusEps: string;
  actualEps: string | null;
  beatTotal: number;
  missTotal: number;
  totalPool: number;
  beatSharePct: number;
  boostedPrizePool: number; // KYRO boost for token pools
  protocolFeeBps: number;
  state: PoolState;
  proposedOutcome: PoolOutcome;
  finalOutcome: PoolOutcome;
  disputeDeadline: number | null;
  disputed: boolean;
  disputeChallenger: string | null;
  disputeReason: string | null;
  evidenceUri: string | null;
  creator: string;
  isCommunityCreated: boolean;
  bettorCount: number;
  minBet: number;
  minSideTotal: number;
  quotes: PoolQuoteDTO;
  createdAt: number;
  updatedAt: number;
}

export interface BetDTO {
  id: string;
  poolAddress: string;
  ticker: string;
  company: string;
  poolType: PoolType;
  settlementSymbol: "USDC" | "KYRO";
  bettor: string;
  isBeat: boolean;
  amount: number;
  amountUsdEq: number;
  fundingAsset: "USDC" | "USDT" | "ETH" | "KYRO";
  txHash: string;
  timestamp: number;
  poolState: PoolState;
  finalOutcome: PoolOutcome;
  claimable: boolean;
  claimed: boolean;
  estimatedPayout: number;
}

export interface ClaimDTO {
  id: string;
  poolAddress: string;
  ticker: string;
  poolType: PoolType;
  settlementSymbol: "USDC" | "KYRO";
  user: string;
  payoutAmount: number;
  feePaid: number;
  isRefund: boolean;
  txHash: string;
  timestamp: number;
}

export interface BonusDTO {
  id: string;
  poolAddress: string;
  ticker: string;
  user: string;
  netProfitUsdc: number;
  tierId: TierId;
  tierBonusBps: number;
  convictionBps: number;
  instantBonusKyro: number;
  lockedBonusKyro: number;
  status: "pending" | "claimed" | "locked" | "lock_claimed";
  unlockTime: number | null;
  lockId: string | null;
  txHash: string | null;
  updatedAt: number;
}

export interface ConvictionLockDTO {
  lockId: string;
  user: string;
  amountKyro: number;
  startTime: number;
  unlockTime: number;
  durationDays: number;
  unlocked: boolean;
  active: boolean;
}

export interface TierConfigDTO {
  id: TierId;
  name: "Scout" | "Runner" | "Operator" | "Apex";
  thresholdUsdc: number;
  bonusBackBps: number;
  feeDiscountBps: number;
  maxBetUsdc: number;
  earlyAccessSeconds: number;
  earlyAccessLabel: string;
  color: string;
  accentColor: string;
  badgeAsset: string;
  lockedBadgeAsset: string;
  perks: readonly string[];
}

export interface TierEventDTO {
  id: string;
  user: string;
  eventType: "TierUpgraded" | "TierGranted" | "TierGrantEnded";
  previousTier: TierId | 0;
  newTier: TierId;
  reason: string | null;
  expiresAt: number | null;
  grantedBy: string | null;
  txHash: string;
  timestamp: number;
}

export interface TierProfileDTO {
  address: string;
  lifetimeWageredUsdc: number;
  earnedTier: TierId;
  grantedTier: TierId | 0;
  grantedExpiresAt: number;
  grantedReason: string | null;
  effectiveTier: TierId;
  tierName: "Scout" | "Runner" | "Operator" | "Apex";
  isGranted: boolean;
  nextTier: TierId | null;
  nextTierThresholdUsdc: number | null;
  progressToNextPct: number;
  bonusBackBps: number;
  feeDiscountBps: number;
  effectiveFeeBps: number;
  maxBetUsdc: number;
  earlyAccessSeconds: number;
  convictionLockedKyro: number;
  convictionMultiplierBps: number;
  updatedAt: number;
}

export type ProposalStatus =
  | "Pending"
  | "Active"
  | "Succeeded"
  | "Defeated"
  | "Queued"
  | "Executed"
  | "Canceled";

export interface ProposalDTO {
  id: string;
  title: string;
  description: string;
  category: "ticker" | "fee" | "treasury" | "parameters";
  proposer: string;
  status: ProposalStatus;
  forVotesKyro: number;
  againstVotesKyro: number;
  abstainVotesKyro: number;
  quorumKyro: number;
  startTime: number;
  endTime: number;
  eta: number | null;
  targetValue: string | null;
  createdAt: number;
}

export interface TickerSuggestionDTO {
  id: string;
  ticker: string;
  company: string;
  sector: string;
  expectedReportDate: string;
  rationale: string;
  submittedBy: string;
  submitterTier: TierId;
  isGranted: boolean;
  upvotes: number;
  status: "open" | "promoted" | "archived";
  createdAt: number;
}

export interface LeaderboardRowDTO {
  rank: number;
  address: string;
  displayName: string | null;
  lifetimeWageredUsdc: number;
  netProfitUsdc: number;
  winCount: number;
  totalBets: number;
  winRatePct: number;
  earnedTier: TierId;
  effectiveTier: TierId;
  tierName: "Scout" | "Runner" | "Operator" | "Apex";
  isGranted: boolean;
  bonusEarnedKyro: number;
}

export interface ActivityItemDTO {
  id: string;
  address: string;
  type:
    | "BetPlaced"
    | "PayoutClaimed"
    | "RefundClaimed"
    | "BonusClaimed"
    | "BonusLocked"
    | "TierUpgraded"
    | "TierGranted"
    | "TierGrantEnded"
    | "PoolCreated"
    | "OutcomeProposed"
    | "OutcomeDisputed"
    | "PoolSettled"
    | "PoolCancelled";
  title: string;
  description: string;
  poolAddress: string | null;
  ticker: string | null;
  amount: number | null;
  symbol: "USDC" | "KYRO" | "ETH" | null;
  txHash: string;
  timestamp: number;
}

export interface EarningsCalendarItemDTO {
  ticker: string;
  company: string;
  sector: string;
  quarterLabel: string;
  reportDate: string; // YYYY-MM-DD
  reportTime: number; // unix sec
  consensusEps: string;
  dataSource: "finnhub" | "fmp" | "curated";
  poolAddress: string | null;
  poolState: PoolState | null;
}

export interface UserBalancesDTO {
  eth: number;
  usdc: number;
  usdt: number;
  kyro: number;
  isDemo: boolean;
}

export interface UserDashboardDTO {
  address: string;
  mode: "live" | "preview";
  balances: UserBalancesDTO;
  tierProfile: TierProfileDTO;
  tierHistory: TierEventDTO[];
  stats: {
    activeStakeUsdc: number;
    winsLast30d: number;
    netProfit30dUsdc: number;
    claimableUsdc: number;
    claimableKyro: number;
    totalBonusesEarnedKyro: number;
    lifetimeWageredUsdc: number;
  };
  activeBets: BetDTO[];
  settledBets: BetDTO[];
  claimablePayouts: BetDTO[];
  bonuses: BonusDTO[];
  convictionLocks: ConvictionLockDTO[];
  claims: ClaimDTO[];
  activity: ActivityItemDTO[];
}

export interface SyncResultDTO {
  synced: boolean;
  mode: "live" | "preview";
  chainId: number | null;
  fromBlock: number | null;
  toBlock: number | null;
  eventsProcessed: number;
  storageMode: "postgres" | "sqlite" | "memory";
  message: string;
}

export interface FaucetResponseDTO {
  ok: boolean;
  mode: "live" | "demo";
  address: string;
  credited: {
    eth: number;
    usdc: number;
    usdt: number;
    kyro: number;
  };
  txHashes: string[];
  message: string;
}
