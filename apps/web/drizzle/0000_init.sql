-- Kyro Postgres Schema (Initial Migration)
-- Mirrors PG_DDL_STATEMENTS in apps/web/src/lib/db/schema.ts.
-- Note: store.ts also runs these CREATE TABLE IF NOT EXISTS statements automatically on startup
-- when DATABASE_URL is configured; run manually if you prefer explicit migrations.

CREATE TABLE IF NOT EXISTS pools (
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
);

CREATE TABLE IF NOT EXISTS bets (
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
);

CREATE TABLE IF NOT EXISTS claims (
  id TEXT PRIMARY KEY,
  pool_address TEXT NOT NULL,
  "user" TEXT NOT NULL,
  payout_amount DOUBLE PRECISION NOT NULL,
  fee_paid DOUBLE PRECISION NOT NULL,
  is_refund BOOLEAN NOT NULL DEFAULT FALSE,
  tx_hash TEXT NOT NULL,
  timestamp BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS bonuses (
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
);

CREATE TABLE IF NOT EXISTS conviction_locks (
  lock_id TEXT PRIMARY KEY,
  "user" TEXT NOT NULL,
  amount_kyro DOUBLE PRECISION NOT NULL,
  start_time BIGINT NOT NULL,
  unlock_time BIGINT NOT NULL,
  duration_days INTEGER NOT NULL,
  unlocked BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS tier_profiles (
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
);

CREATE TABLE IF NOT EXISTS tier_events (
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
);

CREATE TABLE IF NOT EXISTS proposals (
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
);

CREATE TABLE IF NOT EXISTS ticker_suggestions (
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
);

CREATE TABLE IF NOT EXISTS activity_log (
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
);

CREATE TABLE IF NOT EXISTS sync_cursors (
  key TEXT PRIMARY KEY,
  last_block BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);
