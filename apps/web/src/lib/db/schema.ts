import {
  bigint as pgBigint,
  boolean as pgBoolean,
  doublePrecision as pgDouble,
  integer as pgInteger,
  pgTable,
  text as pgText,
} from "drizzle-orm/pg-core";
import {
  integer as sqliteInteger,
  real as sqliteReal,
  sqliteTable,
  text as sqliteText,
} from "drizzle-orm/sqlite-core";

/* -------------------------------------------------------------------------- */
/* SQLite schema (local dev via @libsql/client `file:./data/kyro.db`)         */
/* -------------------------------------------------------------------------- */

export const sqlitePools = sqliteTable("pools", {
  address: sqliteText("address").primaryKey(),
  ticker: sqliteText("ticker").notNull(),
  company: sqliteText("company").notNull(),
  sector: sqliteText("sector").notNull(),
  quarterLabel: sqliteText("quarter_label").notNull(),
  poolType: sqliteText("pool_type").notNull(), // "standard" | "token"
  settlementToken: sqliteText("settlement_token").notNull(),
  settlementSymbol: sqliteText("settlement_symbol").notNull(), // "USDC" | "KYRO"
  reportTime: sqliteInteger("report_time").notNull(),
  lockTime: sqliteInteger("lock_time").notNull(),
  publicOpenTime: sqliteInteger("public_open_time").notNull(),
  earlyAccessLabel: sqliteText("early_access_label"),
  dataSource: sqliteText("data_source").notNull(),
  consensusEps: sqliteText("consensus_eps").notNull(),
  actualEps: sqliteText("actual_eps"),
  beatTotal: sqliteReal("beat_total").notNull(),
  missTotal: sqliteReal("miss_total").notNull(),
  boostedPrizePool: sqliteReal("boosted_prize_pool").notNull(),
  protocolFeeBps: sqliteInteger("protocol_fee_bps").notNull(),
  state: sqliteText("state").notNull(),
  proposedOutcome: sqliteText("proposed_outcome").notNull(),
  finalOutcome: sqliteText("final_outcome").notNull(),
  disputeDeadline: sqliteInteger("dispute_deadline"),
  disputed: sqliteInteger("disputed", { mode: "boolean" }).notNull(),
  disputeChallenger: sqliteText("dispute_challenger"),
  disputeReason: sqliteText("dispute_reason"),
  evidenceUri: sqliteText("evidence_uri"),
  creator: sqliteText("creator").notNull(),
  isCommunityCreated: sqliteInteger("is_community_created", { mode: "boolean" }).notNull(),
  bettorCount: sqliteInteger("bettor_count").notNull(),
  minBet: sqliteReal("min_bet").notNull(),
  minSideTotal: sqliteReal("min_side_total").notNull(),
  createdAt: sqliteInteger("created_at").notNull(),
  updatedAt: sqliteInteger("updated_at").notNull(),
});

export const sqliteBets = sqliteTable("bets", {
  id: sqliteText("id").primaryKey(),
  poolAddress: sqliteText("pool_address").notNull(),
  bettor: sqliteText("bettor").notNull(),
  isBeat: sqliteInteger("is_beat", { mode: "boolean" }).notNull(),
  amount: sqliteReal("amount").notNull(),
  amountUsdEq: sqliteReal("amount_usd_eq").notNull(),
  fundingAsset: sqliteText("funding_asset").notNull(),
  txHash: sqliteText("tx_hash").notNull(),
  timestamp: sqliteInteger("timestamp").notNull(),
  claimed: sqliteInteger("claimed", { mode: "boolean" }).notNull(),
});

export const sqliteClaims = sqliteTable("claims", {
  id: sqliteText("id").primaryKey(),
  poolAddress: sqliteText("pool_address").notNull(),
  user: sqliteText("user").notNull(),
  payoutAmount: sqliteReal("payout_amount").notNull(),
  feePaid: sqliteReal("fee_paid").notNull(),
  isRefund: sqliteInteger("is_refund", { mode: "boolean" }).notNull(),
  txHash: sqliteText("tx_hash").notNull(),
  timestamp: sqliteInteger("timestamp").notNull(),
});

export const sqliteBonuses = sqliteTable("bonuses", {
  id: sqliteText("id").primaryKey(),
  poolAddress: sqliteText("pool_address").notNull(),
  ticker: sqliteText("ticker").notNull(),
  user: sqliteText("user").notNull(),
  netProfitUsdc: sqliteReal("net_profit_usdc").notNull(),
  tierId: sqliteInteger("tier_id").notNull(),
  tierBonusBps: sqliteInteger("tier_bonus_bps").notNull(),
  convictionBps: sqliteInteger("conviction_bps").notNull(),
  instantBonusKyro: sqliteReal("instant_bonus_kyro").notNull(),
  lockedBonusKyro: sqliteReal("locked_bonus_kyro").notNull(),
  status: sqliteText("status").notNull(),
  unlockTime: sqliteInteger("unlock_time"),
  lockId: sqliteText("lock_id"),
  txHash: sqliteText("tx_hash"),
  updatedAt: sqliteInteger("updated_at").notNull(),
});

export const sqliteConvictionLocks = sqliteTable("conviction_locks", {
  lockId: sqliteText("lock_id").primaryKey(),
  user: sqliteText("user").notNull(),
  amountKyro: sqliteReal("amount_kyro").notNull(),
  startTime: sqliteInteger("start_time").notNull(),
  unlockTime: sqliteInteger("unlock_time").notNull(),
  durationDays: sqliteInteger("duration_days").notNull(),
  unlocked: sqliteInteger("unlocked", { mode: "boolean" }).notNull(),
});

export const sqliteTierProfiles = sqliteTable("tier_profiles", {
  address: sqliteText("address").primaryKey(),
  displayName: sqliteText("display_name"),
  lifetimeWageredUsdc: sqliteReal("lifetime_wagered_usdc").notNull(),
  netProfitUsdc: sqliteReal("net_profit_usdc").notNull(),
  winCount: sqliteInteger("win_count").notNull(),
  totalBets: sqliteInteger("total_bets").notNull(),
  bonusEarnedKyro: sqliteReal("bonus_earned_kyro").notNull(),
  earnedTier: sqliteInteger("earned_tier").notNull(),
  grantedTier: sqliteInteger("granted_tier").notNull(),
  grantedExpiresAt: sqliteInteger("granted_expires_at").notNull(),
  grantedReason: sqliteText("granted_reason"),
  convictionLockedKyro: sqliteReal("conviction_locked_kyro").notNull(),
  updatedAt: sqliteInteger("updated_at").notNull(),
});

export const sqliteTierEvents = sqliteTable("tier_events", {
  id: sqliteText("id").primaryKey(),
  user: sqliteText("user").notNull(),
  eventType: sqliteText("event_type").notNull(),
  previousTier: sqliteInteger("previous_tier").notNull(),
  newTier: sqliteInteger("new_tier").notNull(),
  reason: sqliteText("reason"),
  expiresAt: sqliteInteger("expires_at"),
  grantedBy: sqliteText("granted_by"),
  txHash: sqliteText("tx_hash").notNull(),
  timestamp: sqliteInteger("timestamp").notNull(),
});

export const sqliteProposals = sqliteTable("proposals", {
  id: sqliteText("id").primaryKey(),
  title: sqliteText("title").notNull(),
  description: sqliteText("description").notNull(),
  category: sqliteText("category").notNull(),
  proposer: sqliteText("proposer").notNull(),
  status: sqliteText("status").notNull(),
  forVotesKyro: sqliteReal("for_votes_kyro").notNull(),
  againstVotesKyro: sqliteReal("against_votes_kyro").notNull(),
  abstainVotesKyro: sqliteReal("abstain_votes_kyro").notNull(),
  quorumKyro: sqliteReal("quorum_kyro").notNull(),
  startTime: sqliteInteger("start_time").notNull(),
  endTime: sqliteInteger("end_time").notNull(),
  eta: sqliteInteger("eta"),
  targetValue: sqliteText("target_value"),
  createdAt: sqliteInteger("created_at").notNull(),
});

export const sqliteTickerSuggestions = sqliteTable("ticker_suggestions", {
  id: sqliteText("id").primaryKey(),
  ticker: sqliteText("ticker").notNull(),
  company: sqliteText("company").notNull(),
  sector: sqliteText("sector").notNull(),
  expectedReportDate: sqliteText("expected_report_date").notNull(),
  rationale: sqliteText("rationale").notNull(),
  submittedBy: sqliteText("submitted_by").notNull(),
  submitterTier: sqliteInteger("submitter_tier").notNull(),
  isGranted: sqliteInteger("is_granted", { mode: "boolean" }).notNull(),
  upvotes: sqliteInteger("upvotes").notNull(),
  status: sqliteText("status").notNull(),
  createdAt: sqliteInteger("created_at").notNull(),
});

export const sqliteActivityLog = sqliteTable("activity_log", {
  id: sqliteText("id").primaryKey(),
  address: sqliteText("address").notNull(),
  type: sqliteText("type").notNull(),
  title: sqliteText("title").notNull(),
  description: sqliteText("description").notNull(),
  poolAddress: sqliteText("pool_address"),
  ticker: sqliteText("ticker"),
  amount: sqliteReal("amount"),
  symbol: sqliteText("symbol"),
  txHash: sqliteText("tx_hash").notNull(),
  timestamp: sqliteInteger("timestamp").notNull(),
});

export const sqliteSyncCursors = sqliteTable("sync_cursors", {
  key: sqliteText("key").primaryKey(),
  lastBlock: sqliteInteger("last_block").notNull(),
  updatedAt: sqliteInteger("updated_at").notNull(),
});

export const sqliteSchema = {
  pools: sqlitePools,
  bets: sqliteBets,
  claims: sqliteClaims,
  bonuses: sqliteBonuses,
  convictionLocks: sqliteConvictionLocks,
  tierProfiles: sqliteTierProfiles,
  tierEvents: sqliteTierEvents,
  proposals: sqliteProposals,
  tickerSuggestions: sqliteTickerSuggestions,
  activityLog: sqliteActivityLog,
  syncCursors: sqliteSyncCursors,
};

/* -------------------------------------------------------------------------- */
/* Postgres schema (production / Neon via `postgres-js`)                      */
/* -------------------------------------------------------------------------- */

export const pgPools = pgTable("pools", {
  address: pgText("address").primaryKey(),
  ticker: pgText("ticker").notNull(),
  company: pgText("company").notNull(),
  sector: pgText("sector").notNull(),
  quarterLabel: pgText("quarter_label").notNull(),
  poolType: pgText("pool_type").notNull(),
  settlementToken: pgText("settlement_token").notNull(),
  settlementSymbol: pgText("settlement_symbol").notNull(),
  reportTime: pgBigint("report_time", { mode: "number" }).notNull(),
  lockTime: pgBigint("lock_time", { mode: "number" }).notNull(),
  publicOpenTime: pgBigint("public_open_time", { mode: "number" }).notNull(),
  earlyAccessLabel: pgText("early_access_label"),
  dataSource: pgText("data_source").notNull(),
  consensusEps: pgText("consensus_eps").notNull(),
  actualEps: pgText("actual_eps"),
  beatTotal: pgDouble("beat_total").notNull(),
  missTotal: pgDouble("miss_total").notNull(),
  boostedPrizePool: pgDouble("boosted_prize_pool").notNull(),
  protocolFeeBps: pgInteger("protocol_fee_bps").notNull(),
  state: pgText("state").notNull(),
  proposedOutcome: pgText("proposed_outcome").notNull(),
  finalOutcome: pgText("final_outcome").notNull(),
  disputeDeadline: pgBigint("dispute_deadline", { mode: "number" }),
  disputed: pgBoolean("disputed").notNull(),
  disputeChallenger: pgText("dispute_challenger"),
  disputeReason: pgText("dispute_reason"),
  evidenceUri: pgText("evidence_uri"),
  creator: pgText("creator").notNull(),
  isCommunityCreated: pgBoolean("is_community_created").notNull(),
  bettorCount: pgInteger("bettor_count").notNull(),
  minBet: pgDouble("min_bet").notNull(),
  minSideTotal: pgDouble("min_side_total").notNull(),
  createdAt: pgBigint("created_at", { mode: "number" }).notNull(),
  updatedAt: pgBigint("updated_at", { mode: "number" }).notNull(),
});

export const pgBets = pgTable("bets", {
  id: pgText("id").primaryKey(),
  poolAddress: pgText("pool_address").notNull(),
  bettor: pgText("bettor").notNull(),
  isBeat: pgBoolean("is_beat").notNull(),
  amount: pgDouble("amount").notNull(),
  amountUsdEq: pgDouble("amount_usd_eq").notNull(),
  fundingAsset: pgText("funding_asset").notNull(),
  txHash: pgText("tx_hash").notNull(),
  timestamp: pgBigint("timestamp", { mode: "number" }).notNull(),
  claimed: pgBoolean("claimed").notNull(),
});

export const pgClaims = pgTable("claims", {
  id: pgText("id").primaryKey(),
  poolAddress: pgText("pool_address").notNull(),
  user: pgText("user").notNull(),
  payoutAmount: pgDouble("payout_amount").notNull(),
  feePaid: pgDouble("fee_paid").notNull(),
  isRefund: pgBoolean("is_refund").notNull(),
  txHash: pgText("tx_hash").notNull(),
  timestamp: pgBigint("timestamp", { mode: "number" }).notNull(),
});

export const pgBonuses = pgTable("bonuses", {
  id: pgText("id").primaryKey(),
  poolAddress: pgText("pool_address").notNull(),
  ticker: pgText("ticker").notNull(),
  user: pgText("user").notNull(),
  netProfitUsdc: pgDouble("net_profit_usdc").notNull(),
  tierId: pgInteger("tier_id").notNull(),
  tierBonusBps: pgInteger("tier_bonus_bps").notNull(),
  convictionBps: pgInteger("conviction_bps").notNull(),
  instantBonusKyro: pgDouble("instant_bonus_kyro").notNull(),
  lockedBonusKyro: pgDouble("locked_bonus_kyro").notNull(),
  status: pgText("status").notNull(),
  unlockTime: pgBigint("unlock_time", { mode: "number" }),
  lockId: pgText("lock_id"),
  txHash: pgText("tx_hash"),
  updatedAt: pgBigint("updated_at", { mode: "number" }).notNull(),
});

export const pgConvictionLocks = pgTable("conviction_locks", {
  lockId: pgText("lock_id").primaryKey(),
  user: pgText("user").notNull(),
  amountKyro: pgDouble("amount_kyro").notNull(),
  startTime: pgBigint("start_time", { mode: "number" }).notNull(),
  unlockTime: pgBigint("unlock_time", { mode: "number" }).notNull(),
  durationDays: pgInteger("duration_days").notNull(),
  unlocked: pgBoolean("unlocked").notNull(),
});

export const pgTierProfiles = pgTable("tier_profiles", {
  address: pgText("address").primaryKey(),
  displayName: pgText("display_name"),
  lifetimeWageredUsdc: pgDouble("lifetime_wagered_usdc").notNull(),
  netProfitUsdc: pgDouble("net_profit_usdc").notNull(),
  winCount: pgInteger("win_count").notNull(),
  totalBets: pgInteger("total_bets").notNull(),
  bonusEarnedKyro: pgDouble("bonus_earned_kyro").notNull(),
  earnedTier: pgInteger("earned_tier").notNull(),
  grantedTier: pgInteger("granted_tier").notNull(),
  grantedExpiresAt: pgBigint("granted_expires_at", { mode: "number" }).notNull(),
  grantedReason: pgText("granted_reason"),
  convictionLockedKyro: pgDouble("conviction_locked_kyro").notNull(),
  updatedAt: pgBigint("updated_at", { mode: "number" }).notNull(),
});

export const pgTierEvents = pgTable("tier_events", {
  id: pgText("id").primaryKey(),
  user: pgText("user").notNull(),
  eventType: pgText("event_type").notNull(),
  previousTier: pgInteger("previous_tier").notNull(),
  newTier: pgInteger("new_tier").notNull(),
  reason: pgText("reason"),
  expiresAt: pgBigint("expires_at", { mode: "number" }),
  grantedBy: pgText("granted_by"),
  txHash: pgText("tx_hash").notNull(),
  timestamp: pgBigint("timestamp", { mode: "number" }).notNull(),
});

export const pgProposals = pgTable("proposals", {
  id: pgText("id").primaryKey(),
  title: pgText("title").notNull(),
  description: pgText("description").notNull(),
  category: pgText("category").notNull(),
  proposer: pgText("proposer").notNull(),
  status: pgText("status").notNull(),
  forVotesKyro: pgDouble("for_votes_kyro").notNull(),
  againstVotesKyro: pgDouble("against_votes_kyro").notNull(),
  abstainVotesKyro: pgDouble("abstain_votes_kyro").notNull(),
  quorumKyro: pgDouble("quorum_kyro").notNull(),
  startTime: pgBigint("start_time", { mode: "number" }).notNull(),
  endTime: pgBigint("end_time", { mode: "number" }).notNull(),
  eta: pgBigint("eta", { mode: "number" }),
  targetValue: pgText("target_value"),
  createdAt: pgBigint("created_at", { mode: "number" }).notNull(),
});

export const pgTickerSuggestions = pgTable("ticker_suggestions", {
  id: pgText("id").primaryKey(),
  ticker: pgText("ticker").notNull(),
  company: pgText("company").notNull(),
  sector: pgText("sector").notNull(),
  expectedReportDate: pgText("expected_report_date").notNull(),
  rationale: pgText("rationale").notNull(),
  submittedBy: pgText("submitted_by").notNull(),
  submitterTier: pgInteger("submitter_tier").notNull(),
  isGranted: pgBoolean("is_granted").notNull(),
  upvotes: pgInteger("upvotes").notNull(),
  status: pgText("status").notNull(),
  createdAt: pgBigint("created_at", { mode: "number" }).notNull(),
});

export const pgActivityLog = pgTable("activity_log", {
  id: pgText("id").primaryKey(),
  address: pgText("address").notNull(),
  type: pgText("type").notNull(),
  title: pgText("title").notNull(),
  description: pgText("description").notNull(),
  poolAddress: pgText("pool_address"),
  ticker: pgText("ticker"),
  amount: pgDouble("amount"),
  symbol: pgText("symbol"),
  txHash: pgText("tx_hash").notNull(),
  timestamp: pgBigint("timestamp", { mode: "number" }).notNull(),
});

export const pgSyncCursors = pgTable("sync_cursors", {
  key: pgText("key").primaryKey(),
  lastBlock: pgBigint("last_block", { mode: "number" }).notNull(),
  updatedAt: pgBigint("updated_at", { mode: "number" }).notNull(),
});

export const pgSchema = {
  pools: pgPools,
  bets: pgBets,
  claims: pgClaims,
  bonuses: pgBonuses,
  convictionLocks: pgConvictionLocks,
  tierProfiles: pgTierProfiles,
  tierEvents: pgTierEvents,
  proposals: pgProposals,
  tickerSuggestions: pgTickerSuggestions,
  activityLog: pgActivityLog,
  syncCursors: pgSyncCursors,
};

/* -------------------------------------------------------------------------- */
/* Canonical row types shared by Postgres, SQLite, and Memory adapters        */
/* -------------------------------------------------------------------------- */

export type PoolRow = typeof sqlitePools.$inferSelect;
export type BetRow = typeof sqliteBets.$inferSelect;
export type ClaimRow = typeof sqliteClaims.$inferSelect;
export type BonusRow = typeof sqliteBonuses.$inferSelect;
export type ConvictionLockRow = typeof sqliteConvictionLocks.$inferSelect;
export type TierProfileRow = typeof sqliteTierProfiles.$inferSelect;
export type TierEventRow = typeof sqliteTierEvents.$inferSelect;
export type ProposalRow = typeof sqliteProposals.$inferSelect;
export type TickerSuggestionRow = typeof sqliteTickerSuggestions.$inferSelect;
export type ActivityLogRow = typeof sqliteActivityLog.$inferSelect;
export type SyncCursorRow = typeof sqliteSyncCursors.$inferSelect;

export const SQLITE_DDL_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS pools (
    address TEXT PRIMARY KEY,
    ticker TEXT NOT NULL,
    company TEXT NOT NULL,
    sector TEXT NOT NULL,
    quarter_label TEXT NOT NULL,
    pool_type TEXT NOT NULL,
    settlement_token TEXT NOT NULL,
    settlement_symbol TEXT NOT NULL,
    report_time INTEGER NOT NULL,
    lock_time INTEGER NOT NULL,
    public_open_time INTEGER NOT NULL,
    early_access_label TEXT,
    data_source TEXT NOT NULL,
    consensus_eps TEXT NOT NULL,
    actual_eps TEXT,
    beat_total REAL NOT NULL,
    miss_total REAL NOT NULL,
    boosted_prize_pool REAL NOT NULL,
    protocol_fee_bps INTEGER NOT NULL,
    state TEXT NOT NULL,
    proposed_outcome TEXT NOT NULL,
    final_outcome TEXT NOT NULL,
    dispute_deadline INTEGER,
    disputed INTEGER NOT NULL DEFAULT 0,
    dispute_challenger TEXT,
    dispute_reason TEXT,
    evidence_uri TEXT,
    creator TEXT NOT NULL,
    is_community_created INTEGER NOT NULL DEFAULT 0,
    bettor_count INTEGER NOT NULL DEFAULT 0,
    min_bet REAL NOT NULL,
    min_side_total REAL NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS bets (
    id TEXT PRIMARY KEY,
    pool_address TEXT NOT NULL,
    bettor TEXT NOT NULL,
    is_beat INTEGER NOT NULL,
    amount REAL NOT NULL,
    amount_usd_eq REAL NOT NULL,
    funding_asset TEXT NOT NULL,
    tx_hash TEXT NOT NULL,
    timestamp INTEGER NOT NULL,
    claimed INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS claims (
    id TEXT PRIMARY KEY,
    pool_address TEXT NOT NULL,
    user TEXT NOT NULL,
    payout_amount REAL NOT NULL,
    fee_paid REAL NOT NULL,
    is_refund INTEGER NOT NULL DEFAULT 0,
    tx_hash TEXT NOT NULL,
    timestamp INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS bonuses (
    id TEXT PRIMARY KEY,
    pool_address TEXT NOT NULL,
    ticker TEXT NOT NULL,
    user TEXT NOT NULL,
    net_profit_usdc REAL NOT NULL,
    tier_id INTEGER NOT NULL,
    tier_bonus_bps INTEGER NOT NULL,
    conviction_bps INTEGER NOT NULL,
    instant_bonus_kyro REAL NOT NULL,
    locked_bonus_kyro REAL NOT NULL,
    status TEXT NOT NULL,
    unlock_time INTEGER,
    lock_id TEXT,
    tx_hash TEXT,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS conviction_locks (
    lock_id TEXT PRIMARY KEY,
    user TEXT NOT NULL,
    amount_kyro REAL NOT NULL,
    start_time INTEGER NOT NULL,
    unlock_time INTEGER NOT NULL,
    duration_days INTEGER NOT NULL,
    unlocked INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS tier_profiles (
    address TEXT PRIMARY KEY,
    display_name TEXT,
    lifetime_wagered_usdc REAL NOT NULL,
    net_profit_usdc REAL NOT NULL,
    win_count INTEGER NOT NULL,
    total_bets INTEGER NOT NULL,
    bonus_earned_kyro REAL NOT NULL,
    earned_tier INTEGER NOT NULL,
    granted_tier INTEGER NOT NULL DEFAULT 0,
    granted_expires_at INTEGER NOT NULL DEFAULT 0,
    granted_reason TEXT,
    conviction_locked_kyro REAL NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS tier_events (
    id TEXT PRIMARY KEY,
    user TEXT NOT NULL,
    event_type TEXT NOT NULL,
    previous_tier INTEGER NOT NULL,
    new_tier INTEGER NOT NULL,
    reason TEXT,
    expires_at INTEGER,
    granted_by TEXT,
    tx_hash TEXT NOT NULL,
    timestamp INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS proposals (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    category TEXT NOT NULL,
    proposer TEXT NOT NULL,
    status TEXT NOT NULL,
    for_votes_kyro REAL NOT NULL,
    against_votes_kyro REAL NOT NULL,
    abstain_votes_kyro REAL NOT NULL,
    quorum_kyro REAL NOT NULL,
    start_time INTEGER NOT NULL,
    end_time INTEGER NOT NULL,
    eta INTEGER,
    target_value TEXT,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS ticker_suggestions (
    id TEXT PRIMARY KEY,
    ticker TEXT NOT NULL,
    company TEXT NOT NULL,
    sector TEXT NOT NULL,
    expected_report_date TEXT NOT NULL,
    rationale TEXT NOT NULL,
    submitted_by TEXT NOT NULL,
    submitter_tier INTEGER NOT NULL,
    is_granted INTEGER NOT NULL DEFAULT 0,
    upvotes INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS activity_log (
    id TEXT PRIMARY KEY,
    address TEXT NOT NULL,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    pool_address TEXT,
    ticker TEXT,
    amount REAL,
    symbol TEXT,
    tx_hash TEXT NOT NULL,
    timestamp INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sync_cursors (
    key TEXT PRIMARY KEY,
    last_block INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
];

export const PG_DDL_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS pools (
    address TEXT PRIMARY KEY,
    ticker TEXT NOT NULL,
    company TEXT NOT NULL,
    sector TEXT NOT NULL,
    quarter_label TEXT NOT NULL,
    pool_type TEXT NOT NULL,
    settlement_token TEXT NOT NULL,
    settlement_symbol TEXT NOT NULL,
    report_time BIGINT NOT NULL,
    lock_time BIGINT NOT NULL,
    public_open_time BIGINT NOT NULL,
    early_access_label TEXT,
    data_source TEXT NOT NULL,
    consensus_eps TEXT NOT NULL,
    actual_eps TEXT,
    beat_total DOUBLE PRECISION NOT NULL,
    miss_total DOUBLE PRECISION NOT NULL,
    boosted_prize_pool DOUBLE PRECISION NOT NULL,
    protocol_fee_bps INTEGER NOT NULL,
    state TEXT NOT NULL,
    proposed_outcome TEXT NOT NULL,
    final_outcome TEXT NOT NULL,
    dispute_deadline BIGINT,
    disputed BOOLEAN NOT NULL DEFAULT FALSE,
    dispute_challenger TEXT,
    dispute_reason TEXT,
    evidence_uri TEXT,
    creator TEXT NOT NULL,
    is_community_created BOOLEAN NOT NULL DEFAULT FALSE,
    bettor_count INTEGER NOT NULL DEFAULT 0,
    min_bet DOUBLE PRECISION NOT NULL,
    min_side_total DOUBLE PRECISION NOT NULL,
    created_at BIGINT NOT NULL,
    updated_at BIGINT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS bets (
    id TEXT PRIMARY KEY,
    pool_address TEXT NOT NULL,
    bettor TEXT NOT NULL,
    is_beat BOOLEAN NOT NULL,
    amount DOUBLE PRECISION NOT NULL,
    amount_usd_eq DOUBLE PRECISION NOT NULL,
    funding_asset TEXT NOT NULL,
    tx_hash TEXT NOT NULL,
    timestamp BIGINT NOT NULL,
    claimed BOOLEAN NOT NULL DEFAULT FALSE
  )`,
  `CREATE TABLE IF NOT EXISTS claims (
    id TEXT PRIMARY KEY,
    pool_address TEXT NOT NULL,
    "user" TEXT NOT NULL,
    payout_amount DOUBLE PRECISION NOT NULL,
    fee_paid DOUBLE PRECISION NOT NULL,
    is_refund BOOLEAN NOT NULL DEFAULT FALSE,
    tx_hash TEXT NOT NULL,
    timestamp BIGINT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS bonuses (
    id TEXT PRIMARY KEY,
    pool_address TEXT NOT NULL,
    ticker TEXT NOT NULL,
    "user" TEXT NOT NULL,
    net_profit_usdc DOUBLE PRECISION NOT NULL,
    tier_id INTEGER NOT NULL,
    tier_bonus_bps INTEGER NOT NULL,
    conviction_bps INTEGER NOT NULL,
    instant_bonus_kyro DOUBLE PRECISION NOT NULL,
    locked_bonus_kyro DOUBLE PRECISION NOT NULL,
    status TEXT NOT NULL,
    unlock_time BIGINT,
    lock_id TEXT,
    tx_hash TEXT,
    updated_at BIGINT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS conviction_locks (
    lock_id TEXT PRIMARY KEY,
    "user" TEXT NOT NULL,
    amount_kyro DOUBLE PRECISION NOT NULL,
    start_time BIGINT NOT NULL,
    unlock_time BIGINT NOT NULL,
    duration_days INTEGER NOT NULL,
    unlocked BOOLEAN NOT NULL DEFAULT FALSE
  )`,
  `CREATE TABLE IF NOT EXISTS tier_profiles (
    address TEXT PRIMARY KEY,
    display_name TEXT,
    lifetime_wagered_usdc DOUBLE PRECISION NOT NULL,
    net_profit_usdc DOUBLE PRECISION NOT NULL,
    win_count INTEGER NOT NULL,
    total_bets INTEGER NOT NULL,
    bonus_earned_kyro DOUBLE PRECISION NOT NULL,
    earned_tier INTEGER NOT NULL,
    granted_tier INTEGER NOT NULL DEFAULT 0,
    granted_expires_at BIGINT NOT NULL DEFAULT 0,
    granted_reason TEXT,
    conviction_locked_kyro DOUBLE PRECISION NOT NULL DEFAULT 0,
    updated_at BIGINT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS tier_events (
    id TEXT PRIMARY KEY,
    "user" TEXT NOT NULL,
    event_type TEXT NOT NULL,
    previous_tier INTEGER NOT NULL,
    new_tier INTEGER NOT NULL,
    reason TEXT,
    expires_at BIGINT,
    granted_by TEXT,
    tx_hash TEXT NOT NULL,
    timestamp BIGINT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS proposals (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    category TEXT NOT NULL,
    proposer TEXT NOT NULL,
    status TEXT NOT NULL,
    for_votes_kyro DOUBLE PRECISION NOT NULL,
    against_votes_kyro DOUBLE PRECISION NOT NULL,
    abstain_votes_kyro DOUBLE PRECISION NOT NULL,
    quorum_kyro DOUBLE PRECISION NOT NULL,
    start_time BIGINT NOT NULL,
    end_time BIGINT NOT NULL,
    eta BIGINT,
    target_value TEXT,
    created_at BIGINT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS ticker_suggestions (
    id TEXT PRIMARY KEY,
    ticker TEXT NOT NULL,
    company TEXT NOT NULL,
    sector TEXT NOT NULL,
    expected_report_date TEXT NOT NULL,
    rationale TEXT NOT NULL,
    submitted_by TEXT NOT NULL,
    submitter_tier INTEGER NOT NULL,
    is_granted BOOLEAN NOT NULL DEFAULT FALSE,
    upvotes INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL,
    created_at BIGINT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS activity_log (
    id TEXT PRIMARY KEY,
    address TEXT NOT NULL,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    pool_address TEXT,
    ticker TEXT,
    amount DOUBLE PRECISION,
    symbol TEXT,
    tx_hash TEXT NOT NULL,
    timestamp BIGINT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sync_cursors (
    key TEXT PRIMARY KEY,
    last_block BIGINT NOT NULL,
    updated_at BIGINT NOT NULL
  )`,
];
