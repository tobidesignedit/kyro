import {
  DEFAULT_CHAIN_ID,
  DEFAULT_KYRO_PER_USDC,
  DISPUTE_WINDOW_SECONDS,
  MIN_BET_USDC,
  MIN_SIDE_TOTAL_USDC,
  MIN_TOKEN_POOL_BET_KYRO,
  MIN_TOKEN_POOL_SIDE_TOTAL_KYRO,
  PROTOCOL_FEE_BPS,
  getChainById,
  poolFactoryAbi,
  resolutionModuleAbi,
  type SyncResultDTO,
} from "@kyro/shared";
import {
  createPublicClient,
  decodeEventLog,
  formatUnits,
  http,
  type Abi,
  type Address,
} from "viem";
import { getKyroStore } from "./store";
import { resolveDeploymentAddresses } from "../web3/deployments";

const CHUNK_SIZE = 2_000n;
const TRACKED_EVENTS = new Set([
  "PoolCreated",
  "BetPlaced",
  "PoolLocked",
  "OutcomeProposed",
  "OutcomeDisputed",
  "PoolSettled",
  "PoolCancelled",
  "PayoutClaimed",
  "BonusClaimed",
  "BonusLocked",
  "TierUpgraded",
  "TierGranted",
  "TierGrantEnded",
]);

interface GeneratedExports {
  chainAddresses: Record<string, Address>;
  abis: Abi[];
  poolAbi: Abi | null;
  factoryAddress: Address | null;
  resolutionAddress: Address | null;
}

async function loadGeneratedContracts(chainId: number): Promise<GeneratedExports> {
  const sharedMod = (await import("@kyro/shared")) as Record<string, unknown>;
  const resolved = resolveDeploymentAddresses(chainId);
  const rawDeployments = (sharedMod.kyroDeployments ??
    sharedMod.DEPLOYMENTS ??
    sharedMod.deployments ??
    {}) as Record<string, Record<string, string>>;
  const chainMap = (resolved ?? rawDeployments[String(chainId)] ?? {}) as Record<
    string,
    string | number
  >;

  const chainAddresses: Record<string, Address> = {};
  for (const [k, v] of Object.entries(chainMap)) {
    if (
      typeof v === "string" &&
      /^0x[0-9a-fA-F]{40}$/.test(v) &&
      v.toLowerCase() !== "0x0000000000000000000000000000000000000000"
    ) {
      chainAddresses[k] = v.toLowerCase() as Address;
    }
  }

  const rawAbis = (sharedMod.ABIS ?? sharedMod.abis ?? {}) as Record<string, unknown>;
  const abis: Abi[] = [];
  for (const abi of Object.values(rawAbis)) {
    if (Array.isArray(abi)) {
      abis.push(abi as Abi);
    }
  }

  // Also check top-level `<Contract>Abi` exports
  for (const [key, val] of Object.entries(sharedMod)) {
    if (key.endsWith("Abi") && Array.isArray(val)) {
      abis.push(val as Abi);
    }
  }

  const poolAbi = Array.isArray(sharedMod.earningsPoolAbi)
    ? (sharedMod.earningsPoolAbi as Abi)
    : null;

  return {
    chainAddresses,
    abis,
    poolAbi,
    factoryAddress: chainAddresses.poolFactory ?? null,
    resolutionAddress: chainAddresses.resolutionModule ?? null,
  };
}

function toNum(value: unknown, decimals: number): number {
  if (typeof value === "bigint") {
    return Number(formatUnits(value, decimals));
  }
  if (typeof value === "number" && Number.isFinite(value)) return value;
  return 0;
}

function toSec(value: unknown, fallback: number): number {
  if (typeof value === "bigint") return Number(value);
  if (typeof value === "number" && Number.isFinite(value)) return Math.floor(value);
  return fallback;
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asAddr(value: unknown): string {
  return typeof value === "string" ? value.toLowerCase() : "";
}

function outcomeName(val: unknown): "None" | "Beat" | "Miss" {
  if (val === true || val === 1 || val === 1n || val === "Beat") return "Beat";
  if (val === false || val === 2 || val === 2n || val === "Miss") return "Miss";
  return "None";
}

function resolveRpcUrl(chainId: number): string | null {
  const configured = process.env.NEXT_PUBLIC_RPC_URL?.trim();
  if (configured) return configured;
  return getChainById(chainId)?.rpcUrls.default.http[0] ?? null;
}

/**
 * Lightweight viem `getLogs` indexer syncing kyro contract events idempotently into the store.
 * Gracefully returns `{ synced: false, mode: "preview" }` when no RPC or deployment exists.
 */
export async function syncIndexer(): Promise<SyncResultDTO> {
  const store = await getKyroStore();
  const storageMode = store.getStorageMode();

  const rawChainId = Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? DEFAULT_CHAIN_ID);
  const chainId = Number.isFinite(rawChainId) && rawChainId > 0 ? rawChainId : DEFAULT_CHAIN_ID;
  const rpcUrl = resolveRpcUrl(chainId);

  if (!rpcUrl) {
    return {
      synced: false,
      mode: "preview",
      chainId,
      fromBlock: null,
      toBlock: null,
      eventsProcessed: 0,
      storageMode,
      message: "No NEXT_PUBLIC_RPC_URL configured — running in preview mode with seed data.",
    };
  }

  let generated: GeneratedExports;
  try {
    generated = await loadGeneratedContracts(chainId);
  } catch {
    return {
      synced: false,
      mode: "preview",
      chainId,
      fromBlock: null,
      toBlock: null,
      eventsProcessed: 0,
      storageMode,
      message: "Generated contract ABIs unavailable — running in preview mode.",
    };
  }

  const watchedAddresses = Object.values(generated.chainAddresses);
  if (watchedAddresses.length === 0 || generated.abis.length === 0) {
    return {
      synced: false,
      mode: "preview",
      chainId,
      fromBlock: null,
      toBlock: null,
      eventsProcessed: 0,
      storageMode,
      message: `No deployed contract addresses found for chain ${chainId} — serving preview data.`,
    };
  }

  const chain = getChainById(chainId);
  const client = createPublicClient({
    chain,
    transport: http(rpcUrl, { timeout: 5_000 }),
  });

  let latestBlock: bigint;
  try {
    latestBlock = await client.getBlockNumber();
  } catch {
    return {
      synced: false,
      mode: "preview",
      chainId,
      fromBlock: null,
      toBlock: null,
      eventsProcessed: 0,
      storageMode,
      message: `Unable to reach RPC at ${rpcUrl} — continuing in preview mode.`,
    };
  }

  const cursorKey = `chain:${chainId}`;
  const lastSynced = await store.getSyncCursor(cursorKey);
  const startBlock = lastSynced !== null ? BigInt(lastSynced) + 1n : latestBlock > 5000n ? latestBlock - 5000n : 0n;

  if (startBlock > latestBlock) {
    return {
      synced: true,
      mode: "live",
      chainId,
      fromBlock: Number(startBlock),
      toBlock: Number(latestBlock),
      eventsProcessed: 0,
      storageMode,
      message: "Already up to date.",
    };
  }

  // Merge unique event items from generated ABIs
  const eventAbiItems = generated.abis
    .flat()
    .filter(
      (item): item is Extract<Abi[number], { type: "event" }> =>
        typeof item === "object" &&
        item !== null &&
        "type" in item &&
        item.type === "event" &&
        "name" in item &&
        typeof item.name === "string" &&
        TRACKED_EVENTS.has(item.name)
    );

  const uniqueEventAbi: Array<Abi[number]> = [];
  const seenSig = new Set<string>();
  for (const item of eventAbiItems) {
    const key = `${item.name}:${(item.inputs ?? []).map((i) => i.type).join(",")}`;
    if (!seenSig.has(key)) {
      seenSig.add(key);
      uniqueEventAbi.push(item);
    }
  }

  if (uniqueEventAbi.length === 0) {
    return {
      synced: false,
      mode: "preview",
      chainId,
      fromBlock: Number(startBlock),
      toBlock: Number(latestBlock),
      eventsProcessed: 0,
      storageMode,
      message: "No matching Kyro event ABIs found in generated exports.",
    };
  }

  let eventsProcessed = 0;
  const nowSec = Math.floor(Date.now() / 1000);

  // Pull logs from known core addresses and any already-indexed pools
  const knownPools = await store.listPools();
  const addressSet = new Set<Address>(watchedAddresses);
  const poolsToHydrate = new Set<Address>();
  for (const pool of knownPools) {
    if (/^0x[0-9a-fA-F]{40}$/.test(pool.address)) {
      const addr = pool.address.toLowerCase() as Address;
      addressSet.add(addr);
      poolsToHydrate.add(addr);
    }
  }

  const newlyDiscoveredPools = new Set<Address>();

  // Always enumerate canonical pools directly from PoolFactory.getAllPools()
  // so cold starts and fresh empty Postgres databases recover every live pool
  // even if deployed more than 5,000 blocks ago.
  if (generated.factoryAddress) {
    try {
      const onChainPools = (await client.readContract({
        address: generated.factoryAddress,
        abi: poolFactoryAbi,
        functionName: "getAllPools",
      })) as Address[];
      for (const rawPoolAddr of onChainPools) {
        if (!/^0x[0-9a-fA-F]{40}$/.test(rawPoolAddr)) continue;
        const poolAddr = rawPoolAddr.toLowerCase() as Address;
        const wasKnown = poolsToHydrate.has(poolAddr);
        addressSet.add(poolAddr);
        poolsToHydrate.add(poolAddr);
        if (!wasKnown) {
          newlyDiscoveredPools.add(poolAddr);
        }
      }
    } catch {
      // Non-fatal: continue with log scan + already-known pools
    }
  }

  const seenLogs = new Set<string>();

  for (let pass = 0; pass < 2; pass++) {
    const scanAddresses = pass === 0 ? [...addressSet] : [...newlyDiscoveredPools];
    if (scanAddresses.length === 0) break;

    for (let from = startBlock; from <= latestBlock; from += CHUNK_SIZE) {
      const to = from + CHUNK_SIZE - 1n < latestBlock ? from + CHUNK_SIZE - 1n : latestBlock;
      const logs = await client.getLogs({
        address: scanAddresses,
        fromBlock: from,
        toBlock: to,
      });

      for (const log of logs) {
        let decoded: { eventName: string; args: Record<string, unknown> } | null = null;
        try {
          const res = decodeEventLog({
            abi: uniqueEventAbi,
            data: log.data,
            topics: log.topics,
          });
          if (!res.eventName) continue;
          decoded = {
            eventName: res.eventName,
            args: (res.args ?? {}) as Record<string, unknown>,
          };
        } catch {
          continue;
        }

        if (!decoded || !TRACKED_EVENTS.has(decoded.eventName)) continue;

        const txHash = log.transactionHash ?? "0x";
        const eventId = `${txHash}-${log.logIndex ?? 0}`;
        if (seenLogs.has(eventId)) continue;
        seenLogs.add(eventId);
        const args = decoded.args;

        switch (decoded.eventName) {
          case "PoolCreated": {
            const poolAddr = asAddr(args.pool ?? log.address);
            if (!poolAddr) break;
            if (!addressSet.has(poolAddr as Address)) {
              newlyDiscoveredPools.add(poolAddr as Address);
            }
            poolsToHydrate.add(poolAddr as Address);
          const isTokenPool = Boolean(args.isTokenPool);
          const reportTime = toSec(args.reportTime, nowSec + 86_400);
          await store.upsertPool({
            address: poolAddr,
            ticker: asString(args.ticker, "UNKNOWN"),
            company: asString(args.company, asString(args.ticker, "Earnings Pool")),
            sector: asString(args.sector, "Equities"),
            quarterLabel: asString(args.quarterLabel, "Q4 2026"),
            poolType: isTokenPool ? "token" : "standard",
            settlementToken: asAddr(args.settlementToken) || "0x0000000000000000000000000000000000000000",
            settlementSymbol: isTokenPool ? "KYRO" : "USDC",
            reportTime,
            lockTime: toSec(args.lockTime, reportTime - 1800),
            publicOpenTime: toSec(args.publicOpenTime, nowSec),
            earlyAccessLabel: null,
            dataSource: asString(args.dataSource, "SEC Form 8-K"),
            consensusEps: asString(args.consensusEps, "—"),
            actualEps: null,
            beatTotal: 0,
            missTotal: 0,
            boostedPrizePool: toNum(args.boostedPrizePool, 18),
            protocolFeeBps: Number(args.protocolFeeBps ?? PROTOCOL_FEE_BPS),
            state: "Open",
            proposedOutcome: "None",
            finalOutcome: "None",
            disputeDeadline: null,
            disputed: false,
            disputeChallenger: null,
            disputeReason: null,
            evidenceUri: null,
            creator: asAddr(args.creator) || "0x0000000000000000000000000000000000000000",
            isCommunityCreated: Boolean(args.isCommunityCreated),
            bettorCount: 0,
            minBet: isTokenPool ? MIN_TOKEN_POOL_BET_KYRO : MIN_BET_USDC,
            minSideTotal: isTokenPool ? MIN_TOKEN_POOL_SIDE_TOTAL_KYRO : MIN_SIDE_TOTAL_USDC,
            createdAt: nowSec,
            updatedAt: nowSec,
          });
          eventsProcessed++;
          break;
        }

        case "BetPlaced": {
          const poolAddr = asAddr(args.pool ?? log.address);
          const bettor = asAddr(args.bettor ?? args.user);
          if (!poolAddr || !bettor) break;
          const pool = await store.getPoolRow(poolAddr);
          const decimals = pool?.poolType === "token" ? 18 : 6;
          const amount = toNum(args.amount, decimals);
          const amountUsdEq = pool?.poolType === "token" ? amount / DEFAULT_KYRO_PER_USDC : amount;
          const inserted = await store.recordIndexedBet({
            id: eventId,
            poolAddress: poolAddr,
            bettor,
            isBeat: Boolean(args.isBeat),
            amount,
            amountUsdEq,
            fundingAsset: pool?.poolType === "token" ? "KYRO" : "USDC",
            txHash,
            timestamp: toSec(args.timestamp, nowSec),
            claimed: false,
          });
          if (inserted) eventsProcessed++;
          break;
        }

        case "PoolLocked": {
          const poolAddr = asAddr(args.pool ?? log.address);
          const pool = await store.getPoolRow(poolAddr);
          if (pool) {
            await store.upsertPool({ ...pool, state: "Locked", updatedAt: nowSec });
            eventsProcessed++;
          }
          break;
        }

        case "OutcomeProposed": {
          const poolAddr = asAddr(args.pool ?? log.address);
          const pool = await store.getPoolRow(poolAddr);
          if (pool) {
            await store.upsertPool({
              ...pool,
              state: "Resolving",
              proposedOutcome: outcomeName(args.isBeat ?? args.outcome),
              disputeDeadline: toSec(args.disputeDeadline, nowSec + DISPUTE_WINDOW_SECONDS),
              evidenceUri: asString(args.evidenceUri) || pool.evidenceUri,
              updatedAt: nowSec,
            });
            eventsProcessed++;
          }
          break;
        }

        case "OutcomeDisputed": {
          const poolAddr = asAddr(args.pool ?? log.address);
          const pool = await store.getPoolRow(poolAddr);
          if (pool) {
            await store.upsertPool({
              ...pool,
              disputed: true,
              disputeChallenger: asAddr(args.challenger) || pool.disputeChallenger,
              disputeReason: asString(args.reason) || pool.disputeReason,
              updatedAt: nowSec,
            });
            eventsProcessed++;
          }
          break;
        }

        case "PoolSettled": {
          const poolAddr = asAddr(args.pool ?? log.address);
          const pool = await store.getPoolRow(poolAddr);
          if (pool) {
            await store.upsertPool({
              ...pool,
              state: "Settled",
              finalOutcome: outcomeName(args.finalBeat ?? args.outcome),
              updatedAt: nowSec,
            });
            eventsProcessed++;
          }
          break;
        }

        case "PoolCancelled": {
          const poolAddr = asAddr(args.pool ?? log.address);
          const pool = await store.getPoolRow(poolAddr);
          if (pool) {
            await store.upsertPool({
              ...pool,
              state: "Cancelled",
              disputeReason: asString(args.reason) || pool.disputeReason,
              updatedAt: nowSec,
            });
            eventsProcessed++;
          }
          break;
        }

        case "PayoutClaimed": {
          const poolAddr = asAddr(args.pool ?? log.address);
          const user = asAddr(args.user ?? args.bettor);
          if (!poolAddr || !user) break;
          const pool = await store.getPoolRow(poolAddr);
          const decimals = pool?.poolType === "token" ? 18 : 6;
          await store.recordIndexedClaim({
            id: eventId,
            poolAddress: poolAddr,
            user,
            payoutAmount: toNum(args.amount ?? args.payout, decimals),
            feePaid: toNum(args.fee ?? 0n, decimals),
            isRefund: Boolean(args.isRefund),
            txHash,
            timestamp: nowSec,
          });
          eventsProcessed++;
          break;
        }

        case "BonusClaimed": {
          const poolAddr = asAddr(args.pool ?? log.address);
          const user = asAddr(args.user);
          if (!user) break;
          const pool = poolAddr ? await store.getPoolRow(poolAddr) : null;
          const amountKyro = toNum(args.amount, 18);
          await store.upsertBonus({
            id: `bonus-${poolAddr || "lock"}-${user}`,
            poolAddress: poolAddr,
            ticker: pool?.ticker ?? "KYRO",
            user,
            netProfitUsdc: 0,
            tierId: 1,
            tierBonusBps: 500,
            convictionBps: 0,
            instantBonusKyro: amountKyro,
            lockedBonusKyro: amountKyro,
            status: "claimed",
            unlockTime: null,
            lockId: args.lockId !== undefined ? String(args.lockId) : null,
            txHash,
            updatedAt: nowSec,
          });
          eventsProcessed++;
          break;
        }

        case "BonusLocked": {
          const poolAddr = asAddr(args.pool ?? log.address);
          const user = asAddr(args.user);
          if (!user) break;
          const pool = poolAddr ? await store.getPoolRow(poolAddr) : null;
          const amountKyro = toNum(args.amount, 18);
          await store.upsertBonus({
            id: `bonus-${poolAddr || "lock"}-${user}`,
            poolAddress: poolAddr,
            ticker: pool?.ticker ?? "KYRO",
            user,
            netProfitUsdc: 0,
            tierId: 1,
            tierBonusBps: 500,
            convictionBps: 0,
            instantBonusKyro: amountKyro / 2,
            lockedBonusKyro: amountKyro,
            status: "locked",
            unlockTime: toSec(args.unlockTime, nowSec + 28 * 86_400),
            lockId: args.lockId !== undefined ? String(args.lockId) : null,
            txHash,
            updatedAt: nowSec,
          });
          eventsProcessed++;
          break;
        }

        case "TierUpgraded": {
          const user = asAddr(args.user);
          if (!user) break;
          const newTier = Number(args.newTier ?? 1);
          await store.recordTierEvent(
            {
              id: eventId,
              user,
              eventType: "TierUpgraded",
              previousTier: Number(args.previousTier ?? 1),
              newTier,
              reason: "Lifetime wager threshold reached",
              expiresAt: null,
              grantedBy: null,
              txHash,
              timestamp: nowSec,
            },
            { earnedTier: newTier }
          );
          eventsProcessed++;
          break;
        }

        case "TierGranted": {
          const user = asAddr(args.user);
          if (!user) break;
          const newTier = Number(args.tier ?? args.newTier ?? 1);
          const expiresAt = toSec(args.expiresAt, 0);
          const reason = asString(args.reason, "Team grant");
          await store.recordTierEvent(
            {
              id: eventId,
              user,
              eventType: "TierGranted",
              previousTier: Number(args.previousTier ?? 1),
              newTier,
              reason,
              expiresAt,
              grantedBy: asAddr(args.grantedBy) || null,
              txHash,
              timestamp: nowSec,
            },
            {
              grantedTier: newTier,
              grantedExpiresAt: expiresAt,
              grantedReason: reason,
            }
          );
          eventsProcessed++;
          break;
        }

        case "TierGrantEnded": {
          const user = asAddr(args.user);
          if (!user) break;
          await store.recordTierEvent(
            {
              id: eventId,
              user,
              eventType: "TierGrantEnded",
              previousTier: Number(args.previousTier ?? 1),
              newTier: Number(args.earnedTier ?? 1),
              reason: "Granted tier expired or revoked",
              expiresAt: nowSec,
              grantedBy: null,
              txHash,
              timestamp: nowSec,
            },
            {
              grantedTier: 0,
              grantedExpiresAt: 0,
              grantedReason: null,
            }
          );
          eventsProcessed++;
          break;
        }
      }
    }
    }
  }

  // Hydrate exact on-chain totals, seed liquidity, boost, and state for all live pools
  if (generated.poolAbi && poolsToHydrate.size > 0) {
    const stateNames = ["Open", "Locked", "Resolving", "Settled", "Cancelled"] as const;
    const outcomeNames = ["None", "Beat", "Miss"] as const;
    for (const poolAddr of poolsToHydrate) {
      try {
        const summary = (await client.readContract({
          address: poolAddr,
          abi: generated.poolAbi,
          functionName: "getPoolSummary",
        })) as {
          ticker: string;
          company: string;
          sector: string;
          reportTime: bigint;
          lockTime: bigint;
          publicOpenTime: bigint;
          dataSource: string;
          consensusEps: string;
          settlementToken: Address;
          protocolFeeBps: number | bigint;
          beatTotal: bigint;
          missTotal: bigint;
          boostedPrizePool: bigint;
          state: number | bigint;
          outcome: number | bigint;
          isTokenPool: boolean;
          isCommunityCreated: boolean;
          creator: Address;
        };
        const existing = await store.getPoolRow(poolAddr);
        const decimals = summary.isTokenPool ? 18 : 6;
        const pubOpen = Number(summary.publicOpenTime);
        const waitSec = pubOpen - nowSec;
        const earlyAccessLabel =
          waitSec > 3600 ? "Apex 24h" : waitSec > 0 ? "Operator 1h" : null;
        const beatTotal = toNum(summary.beatTotal, decimals);
        const missTotal = toNum(summary.missTotal, decimals);

        // Hydrate live resolution info so cold starts preserve proposal/dispute state
        let proposedOutcome = existing?.proposedOutcome ?? "None";
        let disputeDeadline = existing?.disputeDeadline ?? null;
        let disputed = existing?.disputed ?? false;
        let disputeChallenger = existing?.disputeChallenger ?? null;
        let disputeReason = existing?.disputeReason ?? null;
        let evidenceUri = existing?.evidenceUri ?? null;
        const poolState = stateNames[Number(summary.state)] ?? existing?.state ?? "Open";

        if (generated.resolutionAddress) {
          try {
            const info = (await client.readContract({
              address: generated.resolutionAddress,
              abi: resolutionModuleAbi,
              functionName: "getResolutionInfo",
              args: [poolAddr],
            })) as {
              registered: boolean;
              proposedBeat: boolean;
              disputeDeadline: bigint;
              evidenceUri: string;
              disputed: boolean;
              challenger: Address;
              lockedBond: bigint;
              disputeReason: string;
              resolved: boolean;
            };
            if (info.registered && Number(info.disputeDeadline) > 0) {
              proposedOutcome = info.proposedBeat ? "Beat" : "Miss";
              disputeDeadline = Number(info.disputeDeadline);
              disputed = Boolean(info.disputed);
              evidenceUri = info.evidenceUri || evidenceUri;
              disputeChallenger =
                info.challenger && info.challenger !== "0x0000000000000000000000000000000000000000"
                  ? info.challenger.toLowerCase()
                  : null;
              disputeReason = info.disputeReason || null;
            }
          } catch {
            // Keep existing cached resolution metadata on transient RPC errors
          }
        }

        const poolBets = await store.getBetsByPool(poolAddr, 100);
        const distinctBettors = new Set(poolBets.map((b) => b.bettor.toLowerCase())).size;
        const storedBettorCount =
          existing?.bettorCount === 1 && distinctBettors === 0
            ? 0
            : existing?.bettorCount ?? 0;
        const bettorCount = Math.max(storedBettorCount, distinctBettors);

        await store.upsertPool({
          address: poolAddr,
          ticker: summary.ticker || existing?.ticker || "UNKNOWN",
          company: summary.company || existing?.company || summary.ticker,
          sector: summary.sector || existing?.sector || "Equities",
          quarterLabel: existing?.quarterLabel ?? "Q4 2026",
          poolType: summary.isTokenPool ? "token" : "standard",
          settlementToken: summary.settlementToken.toLowerCase(),
          settlementSymbol: summary.isTokenPool ? "KYRO" : "USDC",
          reportTime: Number(summary.reportTime),
          lockTime: Number(summary.lockTime),
          publicOpenTime: pubOpen,
          earlyAccessLabel,
          dataSource: summary.dataSource || existing?.dataSource || "SEC 8-K",
          consensusEps: summary.consensusEps || existing?.consensusEps || "—",
          actualEps: existing?.actualEps ?? null,
          beatTotal,
          missTotal,
          boostedPrizePool: toNum(summary.boostedPrizePool, 18),
          protocolFeeBps: Number(summary.protocolFeeBps ?? PROTOCOL_FEE_BPS),
          state: poolState,
          proposedOutcome,
          finalOutcome: outcomeNames[Number(summary.outcome)] ?? existing?.finalOutcome ?? "None",
          disputeDeadline,
          disputed,
          disputeChallenger,
          disputeReason,
          evidenceUri,
          creator: summary.creator.toLowerCase(),
          isCommunityCreated: Boolean(summary.isCommunityCreated),
          bettorCount,
          minBet: summary.isTokenPool ? MIN_TOKEN_POOL_BET_KYRO : MIN_BET_USDC,
          minSideTotal: summary.isTokenPool ? MIN_TOKEN_POOL_SIDE_TOTAL_KYRO : MIN_SIDE_TOTAL_USDC,
          createdAt: existing?.createdAt ?? nowSec,
          updatedAt: nowSec,
        });
      } catch {
        // Non-contract preview/seed address — leave untouched
      }
    }
  }

  await store.setSyncCursor(cursorKey, Number(latestBlock));

  return {
    synced: true,
    mode: "live",
    chainId,
    fromBlock: Number(startBlock),
    toBlock: Number(latestBlock),
    eventsProcessed,
    storageMode,
    message: `Synced blocks ${startBlock.toString()}..${latestBlock.toString()} (${eventsProcessed} events).`,
  };
}

const AUTO_SYNC_TTL_MS = 30_000;
const AUTO_SYNC_TIMEOUT_MS = 6_000;

const globalForSync = globalThis as typeof globalThis & {
  __kyroSyncInFlight?: Promise<void> | null;
  __kyroLastAutoSyncAt?: number;
};

/**
 * Ensures the store has synced live on-chain state recently (single-flight deduped).
 * Runs automatically on cold starts, empty memory stores, or after the 30s TTL.
 * Never throws on read routes so APIs remain available during transient RPC timeouts.
 */
export async function ensureIndexerSynced(options?: { force?: boolean }): Promise<void> {
  const now = Date.now();
  const lastAt = globalForSync.__kyroLastAutoSyncAt ?? 0;

  if (!options?.force) {
    const store = await getKyroStore();
    const isFresh = lastAt > 0 && now - lastAt < AUTO_SYNC_TTL_MS;
    if (isFresh) {
      if (store.getStorageMode() !== "memory") return;
      const existing = await store.listPools();
      if (existing.length > 0) return;
    }
  }

  if (globalForSync.__kyroSyncInFlight) {
    await globalForSync.__kyroSyncInFlight;
    return;
  }

  const run = (async () => {
    try {
      await Promise.race([
        syncIndexer(),
        new Promise<void>((resolve) => {
          setTimeout(resolve, AUTO_SYNC_TIMEOUT_MS);
        }),
      ]);
      globalForSync.__kyroLastAutoSyncAt = Date.now();
    } catch {
      // Never block or crash read endpoints on transient sync failures
    } finally {
      globalForSync.__kyroSyncInFlight = null;
    }
  })();

  globalForSync.__kyroSyncInFlight = run;
  await run;
}
