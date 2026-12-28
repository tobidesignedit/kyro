import { mkdirSync } from "node:fs";
import path from "node:path";
import {
  DEFAULT_KYRO_PER_USDC,
  KYRO_UNIT,
  PROTOCOL_FEE_BPS,
  TIER_BY_ID,
  TIERS,
  calculateConvictionMultiplierBps,
  calculateEffectiveFeeBps,
  calculateParimutuelReturn,
  estimatePayoutPerUnit,
  getBeatSharePct,
  getEarnedTierFromVolume,
  getEffectiveTier,
  type ActivityItemDTO,
  type BetDTO,
  type BonusDTO,
  type ClaimDTO,
  type ConvictionLockDTO,
  type LeaderboardRowDTO,
  type PoolDTO,
  type PoolOutcome,
  type PoolState,
  type PoolType,
  type ProposalDTO,
  type ProposalStatus,
  type TickerSuggestionDTO,
  type TierEventDTO,
  type TierId,
  type TierProfileDTO,
} from "@kyro/shared";
import { eq } from "drizzle-orm";
import {
  PG_DDL_STATEMENTS,
  SQLITE_DDL_STATEMENTS,
  pgActivityLog,
  pgBets,
  pgBonuses,
  pgClaims,
  pgConvictionLocks,
  pgPools,
  pgProposals,
  pgSchema,
  pgSyncCursors,
  pgTickerSuggestions,
  pgTierEvents,
  pgTierProfiles,
  sqliteActivityLog,
  sqliteBets,
  sqliteBonuses,
  sqliteClaims,
  sqliteConvictionLocks,
  sqlitePools,
  sqliteProposals,
  sqliteSchema,
  sqliteSyncCursors,
  sqliteTickerSuggestions,
  sqliteTierEvents,
  sqliteTierProfiles,
  type ActivityLogRow,
  type BetRow,
  type BonusRow,
  type ClaimRow,
  type ConvictionLockRow,
  type PoolRow,
  type ProposalRow,
  type SyncCursorRow,
  type TickerSuggestionRow,
  type TierEventRow,
  type TierProfileRow,
} from "./schema";
import { buildSeedData } from "./seed-data";

export type StorageMode = "postgres" | "sqlite" | "memory";

export interface PoolFilters {
  status?: PoolState;
  sector?: string;
  type?: PoolType;
  thisWeek?: boolean;
  earlyAccess?: boolean;
  search?: string;
  tierId?: TierId;
}

export interface AddTickerSuggestionInput {
  ticker: string;
  company: string;
  sector: string;
  expectedReportDate: string;
  rationale: string;
  submittedBy: string;
  submitterTier: TierId;
  isGranted: boolean;
}

function normAddr(address: string): string {
  return address.trim().toLowerCase();
}

function asTierId(value: number): TierId {
  if (value >= 4) return 4;
  if (value === 3) return 3;
  if (value === 2) return 2;
  return 1;
}

function asOptionalTierId(value: number): TierId | 0 {
  if (value <= 0) return 0;
  return asTierId(value);
}

interface Snapshot {
  pools: PoolRow[];
  bets: BetRow[];
  claims: ClaimRow[];
  bonuses: BonusRow[];
  convictionLocks: ConvictionLockRow[];
  tierProfiles: TierProfileRow[];
  tierEvents: TierEventRow[];
  proposals: ProposalRow[];
  tickerSuggestions: TickerSuggestionRow[];
  activityLog: ActivityLogRow[];
}

interface DbBackend {
  mode: StorageMode;
  init(): Promise<void>;
  listPools(): Promise<PoolRow[]>;
  getPool(address: string): Promise<PoolRow | null>;
  upsertPool(row: PoolRow): Promise<void>;
  listBets(): Promise<BetRow[]>;
  insertBet(row: BetRow): Promise<boolean>;
  markBetClaimed(poolAddress: string, bettor: string): Promise<void>;
  listClaims(): Promise<ClaimRow[]>;
  insertClaim(row: ClaimRow): Promise<void>;
  listBonuses(): Promise<BonusRow[]>;
  upsertBonus(row: BonusRow): Promise<void>;
  listConvictionLocks(): Promise<ConvictionLockRow[]>;
  listTierProfiles(): Promise<TierProfileRow[]>;
  getTierProfile(address: string): Promise<TierProfileRow | null>;
  upsertTierProfile(row: TierProfileRow): Promise<void>;
  listTierEvents(): Promise<TierEventRow[]>;
  insertTierEvent(row: TierEventRow): Promise<void>;
  listProposals(): Promise<ProposalRow[]>;
  listTickerSuggestions(): Promise<TickerSuggestionRow[]>;
  insertTickerSuggestion(row: TickerSuggestionRow): Promise<void>;
  listActivity(): Promise<ActivityLogRow[]>;
  insertActivity(row: ActivityLogRow): Promise<void>;
  getCursor(key: string): Promise<SyncCursorRow | null>;
  setCursor(key: string, lastBlock: number): Promise<void>;
  ping(): Promise<boolean>;
}

/* -------------------------------------------------------------------------- */
/* Memory backend (Vercel serverless fallback without DATABASE_URL)           */
/* -------------------------------------------------------------------------- */

export function isSeedDataEnabled(): boolean {
  return process.env.KYRO_ENABLE_SEED_DATA === "true";
}

function createMemoryBackend(): DbBackend {
  const pools = new Map<string, PoolRow>();
  const bets = new Map<string, BetRow>();
  const claims = new Map<string, ClaimRow>();
  const bonuses = new Map<string, BonusRow>();
  const convictionLocks = new Map<string, ConvictionLockRow>();
  const tierProfiles = new Map<string, TierProfileRow>();
  const tierEvents = new Map<string, TierEventRow>();
  const proposals = new Map<string, ProposalRow>();
  const tickerSuggestions = new Map<string, TickerSuggestionRow>();
  const activityLog = new Map<string, ActivityLogRow>();
  const cursors = new Map<string, SyncCursorRow>();
  let seeded = false;

  return {
    mode: "memory",
    async init() {
      if (seeded) return;
      if (isSeedDataEnabled()) {
        const seed: Snapshot = buildSeedData();
        for (const r of seed.pools) pools.set(normAddr(r.address), { ...r, address: normAddr(r.address) });
        for (const r of seed.bets) bets.set(r.id, { ...r, poolAddress: normAddr(r.poolAddress), bettor: normAddr(r.bettor) });
        for (const r of seed.claims) claims.set(r.id, { ...r, poolAddress: normAddr(r.poolAddress), user: normAddr(r.user) });
        for (const r of seed.bonuses) bonuses.set(r.id, { ...r, poolAddress: normAddr(r.poolAddress), user: normAddr(r.user) });
        for (const r of seed.convictionLocks) convictionLocks.set(r.lockId, { ...r, user: normAddr(r.user) });
        for (const r of seed.tierProfiles) tierProfiles.set(normAddr(r.address), { ...r, address: normAddr(r.address) });
        for (const r of seed.tierEvents) tierEvents.set(r.id, { ...r, user: normAddr(r.user) });
        for (const r of seed.proposals) proposals.set(r.id, { ...r });
        for (const r of seed.tickerSuggestions) tickerSuggestions.set(r.id, { ...r, submittedBy: normAddr(r.submittedBy) });
        for (const r of seed.activityLog) activityLog.set(r.id, { ...r, address: normAddr(r.address) });
      }
      seeded = true;
    },
    async listPools() { return [...pools.values()]; },
    async getPool(address) { return pools.get(normAddr(address)) ?? null; },
    async upsertPool(row) {
      const addr = normAddr(row.address);
      pools.set(addr, { ...row, address: addr });
    },
    async listBets() { return [...bets.values()]; },
    async insertBet(row) {
      if (bets.has(row.id)) return false;
      bets.set(row.id, { ...row, poolAddress: normAddr(row.poolAddress), bettor: normAddr(row.bettor) });
      return true;
    },
    async markBetClaimed(poolAddress, bettor) {
      const p = normAddr(poolAddress);
      const b = normAddr(bettor);
      for (const row of bets.values()) {
        if (normAddr(row.poolAddress) === p && normAddr(row.bettor) === b) {
          row.claimed = true;
        }
      }
    },
    async listClaims() { return [...claims.values()]; },
    async insertClaim(row) {
      if (!claims.has(row.id)) {
        claims.set(row.id, { ...row, poolAddress: normAddr(row.poolAddress), user: normAddr(row.user) });
      }
    },
    async listBonuses() { return [...bonuses.values()]; },
    async upsertBonus(row) {
      bonuses.set(row.id, { ...row, poolAddress: normAddr(row.poolAddress), user: normAddr(row.user) });
    },
    async listConvictionLocks() { return [...convictionLocks.values()]; },
    async listTierProfiles() { return [...tierProfiles.values()]; },
    async getTierProfile(address) { return tierProfiles.get(normAddr(address)) ?? null; },
    async upsertTierProfile(row) {
      const addr = normAddr(row.address);
      tierProfiles.set(addr, { ...row, address: addr });
    },
    async listTierEvents() { return [...tierEvents.values()]; },
    async insertTierEvent(row) {
      if (!tierEvents.has(row.id)) {
        tierEvents.set(row.id, { ...row, user: normAddr(row.user) });
      }
    },
    async listProposals() { return [...proposals.values()]; },
    async listTickerSuggestions() { return [...tickerSuggestions.values()]; },
    async insertTickerSuggestion(row) {
      tickerSuggestions.set(row.id, { ...row, submittedBy: normAddr(row.submittedBy) });
    },
    async listActivity() { return [...activityLog.values()]; },
    async insertActivity(row) {
      if (!activityLog.has(row.id)) {
        activityLog.set(row.id, { ...row, address: normAddr(row.address) });
      }
    },
    async getCursor(key) { return cursors.get(key) ?? null; },
    async setCursor(key, lastBlock) {
      cursors.set(key, { key, lastBlock, updatedAt: Math.floor(Date.now() / 1000) });
    },
    async ping() { return true; },
  };
}

/* -------------------------------------------------------------------------- */
/* SQLite backend (@libsql/client local `file:./data/kyro.db`)                */
/* -------------------------------------------------------------------------- */

async function createSqliteBackend(url: string): Promise<DbBackend> {
  if (url.startsWith("file:")) {
    const rawPath = url.slice("file:".length);
    if (rawPath && rawPath !== ":memory:") {
      const absDir = path.dirname(path.resolve(process.cwd(), rawPath));
      mkdirSync(absDir, { recursive: true });
    }
  }

  const [{ createClient }, { drizzle }] = await Promise.all([
    import("@libsql/client"),
    import("drizzle-orm/libsql"),
  ]);

  const client = createClient({ url });
  const db = drizzle(client, { schema: sqliteSchema });

  return {
    mode: "sqlite",
    async init() {
      for (const ddl of SQLITE_DDL_STATEMENTS) {
        await client.execute(ddl);
      }

      const existing = await db.select().from(sqlitePools).limit(1);
      if (existing.length === 0 && isSeedDataEnabled()) {
        const seed = buildSeedData();
        for (const r of seed.pools) {
          await db.insert(sqlitePools).values({ ...r, address: normAddr(r.address) }).onConflictDoNothing();
        }
        for (const r of seed.bets) {
          await db.insert(sqliteBets).values({ ...r, poolAddress: normAddr(r.poolAddress), bettor: normAddr(r.bettor) }).onConflictDoNothing();
        }
        for (const r of seed.claims) {
          await db.insert(sqliteClaims).values({ ...r, poolAddress: normAddr(r.poolAddress), user: normAddr(r.user) }).onConflictDoNothing();
        }
        for (const r of seed.bonuses) {
          await db.insert(sqliteBonuses).values({ ...r, poolAddress: normAddr(r.poolAddress), user: normAddr(r.user) }).onConflictDoNothing();
        }
        for (const r of seed.convictionLocks) {
          await db.insert(sqliteConvictionLocks).values({ ...r, user: normAddr(r.user) }).onConflictDoNothing();
        }
        for (const r of seed.tierProfiles) {
          await db.insert(sqliteTierProfiles).values({ ...r, address: normAddr(r.address) }).onConflictDoNothing();
        }
        for (const r of seed.tierEvents) {
          await db.insert(sqliteTierEvents).values({ ...r, user: normAddr(r.user) }).onConflictDoNothing();
        }
        for (const r of seed.proposals) {
          await db.insert(sqliteProposals).values(r).onConflictDoNothing();
        }
        for (const r of seed.tickerSuggestions) {
          await db.insert(sqliteTickerSuggestions).values({ ...r, submittedBy: normAddr(r.submittedBy) }).onConflictDoNothing();
        }
        for (const r of seed.activityLog) {
          await db.insert(sqliteActivityLog).values({ ...r, address: normAddr(r.address) }).onConflictDoNothing();
        }
      }
    },
    async listPools() {
      return db.select().from(sqlitePools);
    },
    async getPool(address) {
      const rows = await db.select().from(sqlitePools).where(eq(sqlitePools.address, normAddr(address))).limit(1);
      return rows[0] ?? null;
    },
    async upsertPool(row) {
      const normalized = { ...row, address: normAddr(row.address) };
      await db
        .insert(sqlitePools)
        .values(normalized)
        .onConflictDoUpdate({
          target: sqlitePools.address,
          set: normalized,
        });
    },
    async listBets() {
      return db.select().from(sqliteBets);
    },
    async insertBet(row) {
      const normalized = { ...row, poolAddress: normAddr(row.poolAddress), bettor: normAddr(row.bettor) };
      const existing = await db.select({ id: sqliteBets.id }).from(sqliteBets).where(eq(sqliteBets.id, row.id)).limit(1);
      if (existing.length > 0) return false;
      await db.insert(sqliteBets).values(normalized).onConflictDoNothing();
      return true;
    },
    async markBetClaimed(poolAddress, bettor) {
      const all = await db.select().from(sqliteBets).where(eq(sqliteBets.poolAddress, normAddr(poolAddress)));
      const targetBettor = normAddr(bettor);
      for (const bet of all) {
        if (normAddr(bet.bettor) === targetBettor && !bet.claimed) {
          await db.update(sqliteBets).set({ claimed: true }).where(eq(sqliteBets.id, bet.id));
        }
      }
    },
    async listClaims() {
      return db.select().from(sqliteClaims);
    },
    async insertClaim(row) {
      await db
        .insert(sqliteClaims)
        .values({ ...row, poolAddress: normAddr(row.poolAddress), user: normAddr(row.user) })
        .onConflictDoNothing();
    },
    async listBonuses() {
      return db.select().from(sqliteBonuses);
    },
    async upsertBonus(row) {
      const normalized = { ...row, poolAddress: normAddr(row.poolAddress), user: normAddr(row.user) };
      await db
        .insert(sqliteBonuses)
        .values(normalized)
        .onConflictDoUpdate({
          target: sqliteBonuses.id,
          set: normalized,
        });
    },
    async listConvictionLocks() {
      return db.select().from(sqliteConvictionLocks);
    },
    async listTierProfiles() {
      return db.select().from(sqliteTierProfiles);
    },
    async getTierProfile(address) {
      const rows = await db
        .select()
        .from(sqliteTierProfiles)
        .where(eq(sqliteTierProfiles.address, normAddr(address)))
        .limit(1);
      return rows[0] ?? null;
    },
    async upsertTierProfile(row) {
      const normalized = { ...row, address: normAddr(row.address) };
      await db
        .insert(sqliteTierProfiles)
        .values(normalized)
        .onConflictDoUpdate({
          target: sqliteTierProfiles.address,
          set: normalized,
        });
    },
    async listTierEvents() {
      return db.select().from(sqliteTierEvents);
    },
    async insertTierEvent(row) {
      await db
        .insert(sqliteTierEvents)
        .values({ ...row, user: normAddr(row.user) })
        .onConflictDoNothing();
    },
    async listProposals() {
      return db.select().from(sqliteProposals);
    },
    async listTickerSuggestions() {
      return db.select().from(sqliteTickerSuggestions);
    },
    async insertTickerSuggestion(row) {
      await db
        .insert(sqliteTickerSuggestions)
        .values({ ...row, submittedBy: normAddr(row.submittedBy) })
        .onConflictDoNothing();
    },
    async listActivity() {
      return db.select().from(sqliteActivityLog);
    },
    async insertActivity(row) {
      await db
        .insert(sqliteActivityLog)
        .values({ ...row, address: normAddr(row.address) })
        .onConflictDoNothing();
    },
    async getCursor(key) {
      const rows = await db
        .select()
        .from(sqliteSyncCursors)
        .where(eq(sqliteSyncCursors.key, key))
        .limit(1);
      return rows[0] ?? null;
    },
    async setCursor(key, lastBlock) {
      const row = { key, lastBlock, updatedAt: Math.floor(Date.now() / 1000) };
      await db
        .insert(sqliteSyncCursors)
        .values(row)
        .onConflictDoUpdate({
          target: sqliteSyncCursors.key,
          set: row,
        });
    },
    async ping() {
      try {
        await client.execute("SELECT 1");
        return true;
      } catch {
        return false;
      }
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Postgres backend (`postgres-js` when DATABASE_URL is postgres://)          */
/* -------------------------------------------------------------------------- */

function isRemotePostgresUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.hostname !== "localhost" && parsed.hostname !== "127.0.0.1";
  } catch {
    return false;
  }
}

async function createPostgresBackend(url: string): Promise<DbBackend> {
  const [{ default: postgres }, { drizzle }] = await Promise.all([
    import("postgres"),
    import("drizzle-orm/postgres-js"),
  ]);

  const sql = postgres(url, {
    max: 5,
    prepare: false,
    idle_timeout: 20,
    connect_timeout: 10,
    ssl: isRemotePostgresUrl(url) ? "require" : undefined,
  });
  const db = drizzle(sql, { schema: pgSchema });

  return {
    mode: "postgres",
    async init() {
      for (const ddl of PG_DDL_STATEMENTS) {
        await sql.unsafe(ddl);
      }

      const existing = await db.select().from(pgPools).limit(1);
      if (existing.length === 0 && isSeedDataEnabled()) {
        const seed = buildSeedData();
        for (const r of seed.pools) {
          await db.insert(pgPools).values({ ...r, address: normAddr(r.address) }).onConflictDoNothing();
        }
        for (const r of seed.bets) {
          await db.insert(pgBets).values({ ...r, poolAddress: normAddr(r.poolAddress), bettor: normAddr(r.bettor) }).onConflictDoNothing();
        }
        for (const r of seed.claims) {
          await db.insert(pgClaims).values({ ...r, poolAddress: normAddr(r.poolAddress), user: normAddr(r.user) }).onConflictDoNothing();
        }
        for (const r of seed.bonuses) {
          await db.insert(pgBonuses).values({ ...r, poolAddress: normAddr(r.poolAddress), user: normAddr(r.user) }).onConflictDoNothing();
        }
        for (const r of seed.convictionLocks) {
          await db.insert(pgConvictionLocks).values({ ...r, user: normAddr(r.user) }).onConflictDoNothing();
        }
        for (const r of seed.tierProfiles) {
          await db.insert(pgTierProfiles).values({ ...r, address: normAddr(r.address) }).onConflictDoNothing();
        }
        for (const r of seed.tierEvents) {
          await db.insert(pgTierEvents).values({ ...r, user: normAddr(r.user) }).onConflictDoNothing();
        }
        for (const r of seed.proposals) {
          await db.insert(pgProposals).values(r).onConflictDoNothing();
        }
        for (const r of seed.tickerSuggestions) {
          await db.insert(pgTickerSuggestions).values({ ...r, submittedBy: normAddr(r.submittedBy) }).onConflictDoNothing();
        }
        for (const r of seed.activityLog) {
          await db.insert(pgActivityLog).values({ ...r, address: normAddr(r.address) }).onConflictDoNothing();
        }
      }
    },
    async listPools() {
      return db.select().from(pgPools);
    },
    async getPool(address) {
      const rows = await db.select().from(pgPools).where(eq(pgPools.address, normAddr(address))).limit(1);
      return rows[0] ?? null;
    },
    async upsertPool(row) {
      const normalized = { ...row, address: normAddr(row.address) };
      await db
        .insert(pgPools)
        .values(normalized)
        .onConflictDoUpdate({
          target: pgPools.address,
          set: normalized,
        });
    },
    async listBets() {
      return db.select().from(pgBets);
    },
    async insertBet(row) {
      const existing = await db.select({ id: pgBets.id }).from(pgBets).where(eq(pgBets.id, row.id)).limit(1);
      if (existing.length > 0) return false;
      await db
        .insert(pgBets)
        .values({ ...row, poolAddress: normAddr(row.poolAddress), bettor: normAddr(row.bettor) })
        .onConflictDoNothing();
      return true;
    },
    async markBetClaimed(poolAddress, bettor) {
      const all = await db.select().from(pgBets).where(eq(pgBets.poolAddress, normAddr(poolAddress)));
      const targetBettor = normAddr(bettor);
      for (const bet of all) {
        if (normAddr(bet.bettor) === targetBettor && !bet.claimed) {
          await db.update(pgBets).set({ claimed: true }).where(eq(pgBets.id, bet.id));
        }
      }
    },
    async listClaims() {
      return db.select().from(pgClaims);
    },
    async insertClaim(row) {
      await db
        .insert(pgClaims)
        .values({ ...row, poolAddress: normAddr(row.poolAddress), user: normAddr(row.user) })
        .onConflictDoNothing();
    },
    async listBonuses() {
      return db.select().from(pgBonuses);
    },
    async upsertBonus(row) {
      const normalized = { ...row, poolAddress: normAddr(row.poolAddress), user: normAddr(row.user) };
      await db
        .insert(pgBonuses)
        .values(normalized)
        .onConflictDoUpdate({
          target: pgBonuses.id,
          set: normalized,
        });
    },
    async listConvictionLocks() {
      return db.select().from(pgConvictionLocks);
    },
    async listTierProfiles() {
      return db.select().from(pgTierProfiles);
    },
    async getTierProfile(address) {
      const rows = await db
        .select()
        .from(pgTierProfiles)
        .where(eq(pgTierProfiles.address, normAddr(address)))
        .limit(1);
      return rows[0] ?? null;
    },
    async upsertTierProfile(row) {
      const normalized = { ...row, address: normAddr(row.address) };
      await db
        .insert(pgTierProfiles)
        .values(normalized)
        .onConflictDoUpdate({
          target: pgTierProfiles.address,
          set: normalized,
        });
    },
    async listTierEvents() {
      return db.select().from(pgTierEvents);
    },
    async insertTierEvent(row) {
      await db
        .insert(pgTierEvents)
        .values({ ...row, user: normAddr(row.user) })
        .onConflictDoNothing();
    },
    async listProposals() {
      return db.select().from(pgProposals);
    },
    async listTickerSuggestions() {
      return db.select().from(pgTickerSuggestions);
    },
    async insertTickerSuggestion(row) {
      await db
        .insert(pgTickerSuggestions)
        .values({ ...row, submittedBy: normAddr(row.submittedBy) })
        .onConflictDoNothing();
    },
    async listActivity() {
      return db.select().from(pgActivityLog);
    },
    async insertActivity(row) {
      await db
        .insert(pgActivityLog)
        .values({ ...row, address: normAddr(row.address) })
        .onConflictDoNothing();
    },
    async getCursor(key) {
      const rows = await db
        .select()
        .from(pgSyncCursors)
        .where(eq(pgSyncCursors.key, key))
        .limit(1);
      return rows[0] ?? null;
    },
    async setCursor(key, lastBlock) {
      const row = { key, lastBlock, updatedAt: Math.floor(Date.now() / 1000) };
      await db
        .insert(pgSyncCursors)
        .values(row)
        .onConflictDoUpdate({
          target: pgSyncCursors.key,
          set: row,
        });
    },
    async ping() {
      try {
        await sql`SELECT 1`;
        return true;
      } catch {
        return false;
      }
    },
  };
}

/* -------------------------------------------------------------------------- */
/* DTO mappers & high-level KyroStore                                         */
/* -------------------------------------------------------------------------- */

function toPoolDTO(row: PoolRow, tierId: TierId = 1): PoolDTO {
  const tierDef = TIER_BY_ID[tierId];
  const effectiveFeeBps = calculateEffectiveFeeBps(
    row.protocolFeeBps,
    tierDef.feeDiscountBps
  );
  const boostForQuote = row.poolType === "token" ? row.boostedPrizePool : 0;

  return {
    address: normAddr(row.address),
    ticker: row.ticker,
    company: row.company,
    sector: row.sector,
    quarterLabel: row.quarterLabel,
    poolType: row.poolType as PoolType,
    settlementToken: row.settlementToken,
    settlementSymbol: row.settlementSymbol as "USDC" | "KYRO",
    reportTime: row.reportTime,
    lockTime: row.lockTime,
    publicOpenTime: row.publicOpenTime,
    earlyAccessLabel: row.earlyAccessLabel,
    dataSource: row.dataSource,
    consensusEps: row.consensusEps,
    actualEps: row.actualEps,
    beatTotal: row.beatTotal,
    missTotal: row.missTotal,
    totalPool: row.beatTotal + row.missTotal,
    beatSharePct: getBeatSharePct(row.beatTotal, row.missTotal),
    boostedPrizePool: row.boostedPrizePool,
    protocolFeeBps: row.protocolFeeBps,
    state: row.state as PoolState,
    proposedOutcome: row.proposedOutcome as PoolOutcome,
    finalOutcome: row.finalOutcome as PoolOutcome,
    disputeDeadline: row.disputeDeadline,
    disputed: Boolean(row.disputed),
    disputeChallenger: row.disputeChallenger,
    disputeReason: row.disputeReason,
    evidenceUri: row.evidenceUri,
    creator: normAddr(row.creator),
    isCommunityCreated: Boolean(row.isCommunityCreated),
    bettorCount: row.bettorCount,
    minBet: row.minBet,
    minSideTotal: row.minSideTotal,
    quotes: {
      beatPayoutPerUnit: estimatePayoutPerUnit(
        true,
        row.beatTotal,
        row.missTotal,
        row.protocolFeeBps,
        tierDef.feeDiscountBps,
        boostForQuote
      ),
      missPayoutPerUnit: estimatePayoutPerUnit(
        false,
        row.beatTotal,
        row.missTotal,
        row.protocolFeeBps,
        tierDef.feeDiscountBps,
        boostForQuote
      ),
      effectiveFeeBps,
      tierId,
    },
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function buildTierProfileDTO(
  address: string,
  row: TierProfileRow | null,
  nowSec: number = Math.floor(Date.now() / 1000)
): TierProfileDTO {
  const addr = normAddr(address);
  const volume = row?.lifetimeWageredUsdc ?? 0;
  const derivedEarned = getEarnedTierFromVolume(volume);
  const earnedTier = row
    ? (Math.max(asTierId(row.earnedTier), derivedEarned) as TierId)
    : 1;
  const grantedTier = row ? asOptionalTierId(row.grantedTier) : 0;
  const grantedExpiresAt = row?.grantedExpiresAt ?? 0;
  const resolved = getEffectiveTier(earnedTier, grantedTier, grantedExpiresAt, nowSec);
  const tierDef = TIER_BY_ID[resolved.tier];

  const nextTierDef = TIERS.find((t) => t.id === (resolved.tier + 1)) ?? null;
  const progressToNextPct = nextTierDef
    ? Math.max(
        0,
        Math.min(
          100,
          Math.round(
            ((volume - TIER_BY_ID[resolved.tier].thresholdUsdc) /
              Math.max(1, nextTierDef.thresholdUsdc - TIER_BY_ID[resolved.tier].thresholdUsdc)) *
              100
          )
        )
      )
    : 100;

  const convictionLockedKyro = row?.convictionLockedKyro ?? 0;
  const convictionWei = BigInt(Math.round(convictionLockedKyro * 1_000_000)) * (KYRO_UNIT / 1_000_000n);
  const convictionMultiplierBps = calculateConvictionMultiplierBps(convictionWei);

  return {
    address: addr,
    lifetimeWageredUsdc: volume,
    earnedTier,
    grantedTier,
    grantedExpiresAt,
    grantedReason: resolved.grantActive ? row?.grantedReason ?? null : null,
    effectiveTier: resolved.tier,
    tierName: tierDef.name,
    isGranted: resolved.isGranted,
    nextTier: nextTierDef ? nextTierDef.id : null,
    nextTierThresholdUsdc: nextTierDef ? nextTierDef.thresholdUsdc : null,
    progressToNextPct: nextTierDef
      ? Math.max(0, Math.min(100, progressToNextPct))
      : 100,
    bonusBackBps: tierDef.bonusBackBps,
    feeDiscountBps: tierDef.feeDiscountBps,
    effectiveFeeBps: calculateEffectiveFeeBps(PROTOCOL_FEE_BPS, tierDef.feeDiscountBps),
    maxBetUsdc: tierDef.maxBetUsdc,
    earlyAccessSeconds: tierDef.earlyAccessSeconds,
    convictionLockedKyro,
    convictionMultiplierBps,
    updatedAt: row?.updatedAt ?? nowSec,
  };
}

function computeEstimatedBetPayout(
  bet: BetRow,
  pool: PoolRow,
  feeDiscountBps: number
): { claimable: boolean; estimatedPayout: number } {
  const effectiveFeeBps = calculateEffectiveFeeBps(pool.protocolFeeBps, feeDiscountBps);

  if (pool.state === "Cancelled") {
    return { claimable: !bet.claimed, estimatedPayout: bet.amount };
  }

  const winningSide =
    pool.state === "Settled"
      ? pool.finalOutcome === "Beat"
        ? true
        : pool.finalOutcome === "Miss"
          ? false
          : null
      : null;

  if (winningSide !== null && bet.isBeat !== winningSide) {
    return { claimable: false, estimatedPayout: 0 };
  }

  const scale = 1_000_000n;
  const stake = BigInt(Math.round(bet.amount * 1_000_000));
  const winTotal = BigInt(Math.round((bet.isBeat ? pool.beatTotal : pool.missTotal) * 1_000_000));
  const loseTotal = BigInt(Math.round((bet.isBeat ? pool.missTotal : pool.beatTotal) * 1_000_000));
  const boost =
    pool.poolType === "token"
      ? BigInt(Math.round(pool.boostedPrizePool * 1_000_000))
      : 0n;

  const result = calculateParimutuelReturn(stake, winTotal, loseTotal, effectiveFeeBps, boost);
  return {
    claimable: winningSide !== null && !bet.claimed,
    estimatedPayout: Number(result.payout) / Number(scale),
  };
}

function toBetDTO(bet: BetRow, pool: PoolRow, feeDiscountBps: number): BetDTO {
  const { claimable, estimatedPayout } = computeEstimatedBetPayout(bet, pool, feeDiscountBps);
  return {
    id: bet.id,
    poolAddress: normAddr(bet.poolAddress),
    ticker: pool.ticker,
    company: pool.company,
    poolType: pool.poolType as PoolType,
    settlementSymbol: pool.settlementSymbol as "USDC" | "KYRO",
    bettor: normAddr(bet.bettor),
    isBeat: Boolean(bet.isBeat),
    amount: bet.amount,
    amountUsdEq: bet.amountUsdEq,
    fundingAsset: bet.fundingAsset as "USDC" | "USDT" | "ETH" | "KYRO",
    txHash: bet.txHash,
    timestamp: bet.timestamp,
    poolState: pool.state as PoolState,
    finalOutcome: pool.finalOutcome as PoolOutcome,
    claimable,
    claimed: Boolean(bet.claimed),
    estimatedPayout,
  };
}

export class KyroStore {
  constructor(private readonly backend: DbBackend) {}

  getStorageMode(): StorageMode {
    return this.backend.mode;
  }

  async checkDatabaseHealth(): Promise<DatabaseStatus> {
    const databaseUrl = process.env.DATABASE_URL?.trim();
    const isPostgresConfigured = Boolean(
      databaseUrl &&
        (databaseUrl.startsWith("postgres://") || databaseUrl.startsWith("postgresql://"))
    );
    if (!isPostgresConfigured) return "unconfigured";
    if (this.backend.mode !== "postgres") return "fallback-memory";
    const ok = await this.backend.ping();
    globalForKyro.__kyroDatabaseStatus = ok ? "connected" : "fallback-memory";
    return globalForKyro.__kyroDatabaseStatus;
  }

  async listPools(filters: PoolFilters = {}): Promise<PoolDTO[]> {
    const nowSec = Math.floor(Date.now() / 1000);
    const tierId = filters.tierId ?? 1;
    const rows = await this.backend.listPools();

    const filtered = rows.filter((row) => {
      if (filters.status && row.state !== filters.status) return false;
      if (
        filters.sector &&
        row.sector.toLowerCase() !== filters.sector.toLowerCase()
      ) {
        return false;
      }
      if (filters.type && row.poolType !== filters.type) return false;
      if (filters.thisWeek) {
        const diff = row.reportTime - nowSec;
        if (diff < -86_400 || diff > 7 * 86_400) return false;
      }
      if (filters.earlyAccess && row.publicOpenTime <= nowSec) return false;
      if (filters.search) {
        const q = filters.search.trim().toLowerCase();
        if (
          q &&
          !row.ticker.toLowerCase().includes(q) &&
          !row.company.toLowerCase().includes(q) &&
          !row.sector.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });

    const stateOrder: Record<string, number> = {
      Open: 0,
      Locked: 1,
      Resolving: 2,
      Settled: 3,
      Cancelled: 4,
    };

    filtered.sort((a, b) => {
      const orderDiff = (stateOrder[a.state] ?? 9) - (stateOrder[b.state] ?? 9);
      if (orderDiff !== 0) return orderDiff;
      if (a.state === "Open") return a.reportTime - b.reportTime;
      return b.updatedAt - a.updatedAt;
    });

    return filtered.map((row) => toPoolDTO(row, tierId));
  }

  async getPoolByAddress(address: string, tierId: TierId = 1): Promise<PoolDTO | null> {
    const row = await this.backend.getPool(address);
    return row ? toPoolDTO(row, tierId) : null;
  }

  async getPoolRow(address: string): Promise<PoolRow | null> {
    return this.backend.getPool(address);
  }

  async getBetsByPool(poolAddress: string, limit: number = 25): Promise<BetDTO[]> {
    const pool = await this.backend.getPool(poolAddress);
    if (!pool) return [];
    const target = normAddr(poolAddress);
    const bets = (await this.backend.listBets())
      .filter((b) => normAddr(b.poolAddress) === target)
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, limit);
    return bets.map((bet) => toBetDTO(bet, pool, 0));
  }

  async getUserBets(address: string): Promise<BetDTO[]> {
    const addr = normAddr(address);
    const [pools, allBets, profile] = await Promise.all([
      this.backend.listPools(),
      this.backend.listBets(),
      this.backend.getTierProfile(addr),
    ]);
    const poolMap = new Map(pools.map((p) => [normAddr(p.address), p]));
    const tierProfile = buildTierProfileDTO(addr, profile);

    return allBets
      .filter((b) => normAddr(b.bettor) === addr)
      .sort((a, b) => b.timestamp - a.timestamp)
      .map((bet) => {
        const pool = poolMap.get(normAddr(bet.poolAddress));
        if (!pool) return null;
        return toBetDTO(bet, pool, tierProfile.feeDiscountBps);
      })
      .filter((item): item is BetDTO => item !== null);
  }

  async getUserClaims(address: string): Promise<ClaimDTO[]> {
    const addr = normAddr(address);
    const [pools, claims] = await Promise.all([
      this.backend.listPools(),
      this.backend.listClaims(),
    ]);
    const poolMap = new Map(pools.map((p) => [normAddr(p.address), p]));

    return claims
      .filter((c) => normAddr(c.user) === addr)
      .sort((a, b) => b.timestamp - a.timestamp)
      .map((c) => {
        const pool = poolMap.get(normAddr(c.poolAddress));
        return {
          id: c.id,
          poolAddress: normAddr(c.poolAddress),
          ticker: pool?.ticker ?? "UNKNOWN",
          poolType: (pool?.poolType as PoolType) ?? "standard",
          settlementSymbol: (pool?.settlementSymbol as "USDC" | "KYRO") ?? "USDC",
          user: normAddr(c.user),
          payoutAmount: c.payoutAmount,
          feePaid: c.feePaid,
          isRefund: Boolean(c.isRefund),
          txHash: c.txHash,
          timestamp: c.timestamp,
        };
      });
  }

  async getUserBonuses(address: string): Promise<BonusDTO[]> {
    const addr = normAddr(address);
    const rows = (await this.backend.listBonuses())
      .filter((b) => normAddr(b.user) === addr)
      .sort((a, b) => b.updatedAt - a.updatedAt);

    return rows.map((b) => ({
      id: b.id,
      poolAddress: normAddr(b.poolAddress),
      ticker: b.ticker,
      user: normAddr(b.user),
      netProfitUsdc: b.netProfitUsdc,
      tierId: asTierId(b.tierId),
      tierBonusBps: b.tierBonusBps,
      convictionBps: b.convictionBps,
      instantBonusKyro: b.instantBonusKyro,
      lockedBonusKyro: b.lockedBonusKyro,
      status: b.status as BonusDTO["status"],
      unlockTime: b.unlockTime,
      lockId: b.lockId,
      txHash: b.txHash,
      updatedAt: b.updatedAt,
    }));
  }

  async getUserConvictionLocks(address: string): Promise<ConvictionLockDTO[]> {
    const addr = normAddr(address);
    const nowSec = Math.floor(Date.now() / 1000);
    const rows = (await this.backend.listConvictionLocks())
      .filter((l) => normAddr(l.user) === addr)
      .sort((a, b) => b.startTime - a.startTime);

    return rows.map((l) => ({
      lockId: l.lockId,
      user: normAddr(l.user),
      amountKyro: l.amountKyro,
      startTime: l.startTime,
      unlockTime: l.unlockTime,
      durationDays: l.durationDays,
      unlocked: Boolean(l.unlocked),
      active: !l.unlocked && l.unlockTime > nowSec,
    }));
  }

  async getTierProfile(address: string): Promise<TierProfileDTO> {
    const row = await this.backend.getTierProfile(address);
    return buildTierProfileDTO(address, row);
  }

  async getTierHistory(address: string): Promise<TierEventDTO[]> {
    const addr = normAddr(address);
    const rows = (await this.backend.listTierEvents())
      .filter((e) => normAddr(e.user) === addr)
      .sort((a, b) => b.timestamp - a.timestamp);

    return rows.map((e) => ({
      id: e.id,
      user: normAddr(e.user),
      eventType: e.eventType as TierEventDTO["eventType"],
      previousTier: asOptionalTierId(e.previousTier),
      newTier: asTierId(e.newTier),
      reason: e.reason,
      expiresAt: e.expiresAt,
      grantedBy: e.grantedBy,
      txHash: e.txHash,
      timestamp: e.timestamp,
    }));
  }

  async getLeaderboard(limit: number = 50): Promise<LeaderboardRowDTO[]> {
    const nowSec = Math.floor(Date.now() / 1000);
    const rows = (await this.backend.listTierProfiles())
      .sort((a, b) => b.lifetimeWageredUsdc - a.lifetimeWageredUsdc)
      .slice(0, limit);

    return rows.map((row, index) => {
      const profile = buildTierProfileDTO(row.address, row, nowSec);
      const winRatePct =
        row.totalBets > 0
          ? Math.round((row.winCount / row.totalBets) * 1000) / 10
          : 0;
      return {
        rank: index + 1,
        address: normAddr(row.address),
        displayName: row.displayName,
        lifetimeWageredUsdc: row.lifetimeWageredUsdc,
        netProfitUsdc: row.netProfitUsdc,
        winCount: row.winCount,
        totalBets: row.totalBets,
        winRatePct,
        earnedTier: profile.earnedTier,
        effectiveTier: profile.effectiveTier,
        tierName: profile.tierName,
        isGranted: profile.isGranted,
        bonusEarnedKyro: row.bonusEarnedKyro,
      };
    });
  }

  async getProposals(): Promise<ProposalDTO[]> {
    const rows = (await this.backend.listProposals()).sort(
      (a, b) => b.createdAt - a.createdAt
    );
    return rows.map((p) => ({
      id: p.id,
      title: p.title,
      description: p.description,
      category: p.category as ProposalDTO["category"],
      proposer: normAddr(p.proposer),
      status: p.status as ProposalStatus,
      forVotesKyro: p.forVotesKyro,
      againstVotesKyro: p.againstVotesKyro,
      abstainVotesKyro: p.abstainVotesKyro,
      quorumKyro: p.quorumKyro,
      startTime: p.startTime,
      endTime: p.endTime,
      eta: p.eta,
      targetValue: p.targetValue,
      createdAt: p.createdAt,
    }));
  }

  async getTickerSuggestions(): Promise<TickerSuggestionDTO[]> {
    const rows = (await this.backend.listTickerSuggestions()).sort(
      (a, b) => b.upvotes - a.upvotes || b.createdAt - a.createdAt
    );
    return rows.map((s) => ({
      id: s.id,
      ticker: s.ticker,
      company: s.company,
      sector: s.sector,
      expectedReportDate: s.expectedReportDate,
      rationale: s.rationale,
      submittedBy: normAddr(s.submittedBy),
      submitterTier: asTierId(s.submitterTier),
      isGranted: Boolean(s.isGranted),
      upvotes: s.upvotes,
      status: s.status as TickerSuggestionDTO["status"],
      createdAt: s.createdAt,
    }));
  }

  async addTickerSuggestion(
    input: AddTickerSuggestionInput
  ): Promise<TickerSuggestionDTO> {
    const nowSec = Math.floor(Date.now() / 1000);
    const id = `sug-${input.ticker.toLowerCase()}-${nowSec}`;
    const row: TickerSuggestionRow = {
      id,
      ticker: input.ticker.toUpperCase(),
      company: input.company.trim(),
      sector: input.sector.trim(),
      expectedReportDate: input.expectedReportDate,
      rationale: input.rationale.trim(),
      submittedBy: normAddr(input.submittedBy),
      submitterTier: input.submitterTier,
      isGranted: input.isGranted,
      upvotes: 1,
      status: "open",
      createdAt: nowSec,
    };
    await this.backend.insertTickerSuggestion(row);
    return {
      ...row,
      submitterTier: asTierId(row.submitterTier),
      status: "open",
    };
  }

  async getUserActivity(address: string, limit: number = 30): Promise<ActivityItemDTO[]> {
    const addr = normAddr(address);
    const rows = (await this.backend.listActivity())
      .filter((a) => normAddr(a.address) === addr)
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, limit);

    return rows.map((a) => ({
      id: a.id,
      address: normAddr(a.address),
      type: a.type as ActivityItemDTO["type"],
      title: a.title,
      description: a.description,
      poolAddress: a.poolAddress ? normAddr(a.poolAddress) : null,
      ticker: a.ticker,
      amount: a.amount,
      symbol: a.symbol as ActivityItemDTO["symbol"],
      txHash: a.txHash,
      timestamp: a.timestamp,
    }));
  }

  /* Indexer mutation helpers */
  async getSyncCursor(key: string): Promise<number | null> {
    const row = await this.backend.getCursor(key);
    return row ? row.lastBlock : null;
  }

  async setSyncCursor(key: string, lastBlock: number): Promise<void> {
    await this.backend.setCursor(key, lastBlock);
  }

  async upsertPool(row: PoolRow): Promise<void> {
    await this.backend.upsertPool(row);
  }

  async recordIndexedBet(row: BetRow): Promise<boolean> {
    const inserted = await this.backend.insertBet(row);
    if (!inserted) return false;

    const pool = await this.backend.getPool(row.poolAddress);
    if (pool) {
      await this.backend.upsertPool({
        ...pool,
        beatTotal: row.isBeat ? pool.beatTotal + row.amount : pool.beatTotal,
        missTotal: !row.isBeat ? pool.missTotal + row.amount : pool.missTotal,
        bettorCount: pool.bettorCount + 1,
        updatedAt: Math.max(pool.updatedAt, row.timestamp),
      });
    }

    const existingProfile = await this.backend.getTierProfile(row.bettor);
    const nextVolume = (existingProfile?.lifetimeWageredUsdc ?? 0) + row.amountUsdEq;
    const prevEarned = existingProfile ? asTierId(existingProfile.earnedTier) : 1;
    const nextEarned = Math.max(prevEarned, getEarnedTierFromVolume(nextVolume)) as TierId;

    await this.backend.upsertTierProfile({
      address: normAddr(row.bettor),
      displayName: existingProfile?.displayName ?? null,
      lifetimeWageredUsdc: nextVolume,
      netProfitUsdc: existingProfile?.netProfitUsdc ?? 0,
      winCount: existingProfile?.winCount ?? 0,
      totalBets: (existingProfile?.totalBets ?? 0) + 1,
      bonusEarnedKyro: existingProfile?.bonusEarnedKyro ?? 0,
      earnedTier: nextEarned,
      grantedTier: existingProfile?.grantedTier ?? 0,
      grantedExpiresAt: existingProfile?.grantedExpiresAt ?? 0,
      grantedReason: existingProfile?.grantedReason ?? null,
      convictionLockedKyro: existingProfile?.convictionLockedKyro ?? 0,
      updatedAt: row.timestamp,
    });

    await this.backend.insertActivity({
      id: `act-${row.id}`,
      address: normAddr(row.bettor),
      type: "BetPlaced",
      title: `Picked ${row.isBeat ? "BEAT" : "MISS"} on ${pool?.ticker ?? "Pool"}`,
      description: `Staked ${row.amount.toLocaleString("en-US")} ${pool?.settlementSymbol ?? "USDC"}`,
      poolAddress: normAddr(row.poolAddress),
      ticker: pool?.ticker ?? null,
      amount: row.amount,
      symbol: (pool?.settlementSymbol as "USDC" | "KYRO") ?? "USDC",
      txHash: row.txHash,
      timestamp: row.timestamp,
    });

    return true;
  }

  async recordIndexedClaim(row: ClaimRow): Promise<void> {
    await this.backend.insertClaim(row);
    await this.backend.markBetClaimed(row.poolAddress, row.user);
    const pool = await this.backend.getPool(row.poolAddress);

    await this.backend.insertActivity({
      id: `act-${row.id}`,
      address: normAddr(row.user),
      type: row.isRefund ? "RefundClaimed" : "PayoutClaimed",
      title: row.isRefund
        ? `Refund claimed on ${pool?.ticker ?? "Pool"}`
        : `Payout claimed on ${pool?.ticker ?? "Pool"}`,
      description: row.isRefund
        ? `Refunded ${row.payoutAmount.toLocaleString("en-US")} ${pool?.settlementSymbol ?? "USDC"} (0 fee)`
        : `Received ${row.payoutAmount.toLocaleString("en-US")} ${pool?.settlementSymbol ?? "USDC"}`,
      poolAddress: normAddr(row.poolAddress),
      ticker: pool?.ticker ?? null,
      amount: row.payoutAmount,
      symbol: (pool?.settlementSymbol as "USDC" | "KYRO") ?? "USDC",
      txHash: row.txHash,
      timestamp: row.timestamp,
    });
  }

  async upsertBonus(row: BonusRow): Promise<void> {
    await this.backend.upsertBonus(row);
  }

  async recordTierEvent(event: TierEventRow, profilePatch?: Partial<TierProfileRow>): Promise<void> {
    await this.backend.insertTierEvent(event);
    const existing = await this.backend.getTierProfile(event.user);
    await this.backend.upsertTierProfile({
      address: normAddr(event.user),
      displayName: existing?.displayName ?? null,
      lifetimeWageredUsdc: existing?.lifetimeWageredUsdc ?? 0,
      netProfitUsdc: existing?.netProfitUsdc ?? 0,
      winCount: existing?.winCount ?? 0,
      totalBets: existing?.totalBets ?? 0,
      bonusEarnedKyro: existing?.bonusEarnedKyro ?? 0,
      earnedTier: existing?.earnedTier ?? 1,
      grantedTier: existing?.grantedTier ?? 0,
      grantedExpiresAt: existing?.grantedExpiresAt ?? 0,
      grantedReason: existing?.grantedReason ?? null,
      convictionLockedKyro: existing?.convictionLockedKyro ?? 0,
      ...profilePatch,
      updatedAt: event.timestamp,
    });

    await this.backend.insertActivity({
      id: `act-${event.id}`,
      address: normAddr(event.user),
      type: event.eventType as ActivityItemDTO["type"],
      title:
        event.eventType === "TierGranted"
          ? `Team granted ${TIER_BY_ID[asTierId(event.newTier)].name} tier`
          : event.eventType === "TierGrantEnded"
            ? "Team tier grant ended"
            : `Upgraded to ${TIER_BY_ID[asTierId(event.newTier)].name} tier`,
      description: event.reason ?? `Tier updated to ${TIER_BY_ID[asTierId(event.newTier)].name}`,
      poolAddress: null,
      ticker: null,
      amount: null,
      symbol: null,
      txHash: event.txHash,
      timestamp: event.timestamp,
    });
  }

  async insertActivity(row: ActivityLogRow): Promise<void> {
    await this.backend.insertActivity(row);
  }

  getDefaultKyroUsdRate(): number {
    return 1 / DEFAULT_KYRO_PER_USDC;
  }
}

/* -------------------------------------------------------------------------- */
/* Singleton initialization with graceful fallback                            */
/* -------------------------------------------------------------------------- */

export type DatabaseStatus = "connected" | "unconfigured" | "fallback-memory";

const globalForKyro = globalThis as typeof globalThis & {
  __kyroStorePromise?: Promise<KyroStore>;
  __kyroDatabaseStatus?: DatabaseStatus;
};

export function getDatabaseStatus(): DatabaseStatus {
  if (globalForKyro.__kyroDatabaseStatus) {
    return globalForKyro.__kyroDatabaseStatus;
  }
  const databaseUrl = process.env.DATABASE_URL?.trim();
  const isPostgres =
    databaseUrl &&
    (databaseUrl.startsWith("postgres://") || databaseUrl.startsWith("postgresql://"));
  return isPostgres ? "fallback-memory" : "unconfigured";
}

async function initStore(): Promise<KyroStore> {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  const isPostgres =
    databaseUrl &&
    (databaseUrl.startsWith("postgres://") || databaseUrl.startsWith("postgresql://"));

  if (isPostgres) {
    try {
      const pgBackend = await createPostgresBackend(databaseUrl);
      await pgBackend.init();
      globalForKyro.__kyroDatabaseStatus = "connected";
      return new KyroStore(pgBackend);
    } catch (err) {
      console.warn("[kyro:db] Postgres initialization failed, falling back to memory store:", err);
      globalForKyro.__kyroDatabaseStatus = "fallback-memory";
      const mem = createMemoryBackend();
      await mem.init();
      return new KyroStore(mem);
    }
  }

  globalForKyro.__kyroDatabaseStatus = "unconfigured";

  if (!process.env.VERCEL) {
    try {
      const sqliteUrl = databaseUrl || "file:./data/kyro.db";
      const sqliteBackend = await createSqliteBackend(sqliteUrl);
      await sqliteBackend.init();
      return new KyroStore(sqliteBackend);
    } catch (err) {
      console.warn("[kyro:db] SQLite initialization failed, falling back to memory store:", err);
    }
  }

  const mem = createMemoryBackend();
  await mem.init();
  return new KyroStore(mem);
}

export async function getKyroStore(): Promise<KyroStore> {
  if (!globalForKyro.__kyroStorePromise) {
    globalForKyro.__kyroStorePromise = initStore();
  }
  return globalForKyro.__kyroStorePromise;
}
