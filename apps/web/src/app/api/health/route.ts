import { DEFAULT_CHAIN_ID, getChainById } from "@kyro/shared";
import { NextResponse } from "next/server";
import { createPublicClient, http } from "viem";
import { ensureIndexerSynced, getKyroStore, isSeedDataEnabled } from "@/lib/db";
import { resolveDeploymentAddresses } from "@/lib/web3/deployments";

export const dynamic = "force-dynamic";

export async function GET() {
  const rawChainId = Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? DEFAULT_CHAIN_ID);
  const chainId = Number.isFinite(rawChainId) && rawChainId > 0 ? rawChainId : DEFAULT_CHAIN_ID;
  const chain = getChainById(chainId);
  const rpcUrl =
    process.env.NEXT_PUBLIC_RPC_URL?.trim() || chain?.rpcUrls.default.http[0] || "";
  const deployment = resolveDeploymentAddresses(chainId);

  let rpcReachable = false;
  let latestBlock: number | null = null;
  if (rpcUrl) {
    try {
      const client = createPublicClient({
        chain,
        transport: http(rpcUrl, { timeout: 3_500 }),
      });
      const block = await client.getBlockNumber();
      rpcReachable = true;
      latestBlock = Number(block);
    } catch {
      rpcReachable = false;
    }
  }

  let storageMode: string = "unavailable";
  let databaseStatus: string = "unconfigured";
  let poolCount = 0;
  try {
    await ensureIndexerSynced();
    const store = await getKyroStore();
    storageMode = store.getStorageMode();
    databaseStatus = await store.checkDatabaseHealth();
    const pools = await store.listPools();
    poolCount = pools.length;
  } catch {
    storageMode = "error";
    databaseStatus = "fallback-memory";
  }

  const earningsConfigured = Boolean(
    process.env.FINNHUB_API_KEY?.trim() || process.env.FMP_API_KEY?.trim()
  );
  const earningsSource = process.env.FINNHUB_API_KEY?.trim()
    ? "finnhub"
    : process.env.FMP_API_KEY?.trim()
      ? "fmp"
      : isSeedDataEnabled()
        ? "curated"
        : "unconfigured";

  const contractsDeployed = Boolean(deployment);
  const status = contractsDeployed && rpcReachable ? "live" : "pre-deployment";

  return NextResponse.json(
    {
      status,
      timestamp: new Date().toISOString(),
      chainId,
      chainName: chain?.name ?? `Chain ${chainId}`,
      rpcReachable,
      latestBlock,
      contractsDeployed,
      poolFactoryAddress: deployment?.poolFactory ?? null,
      storageMode,
      databaseStatus,
      poolCount,
      seedDataEnabled: isSeedDataEnabled(),
      earningsSource,
      earningsConfigured,
      faucetEnabled: Boolean(!process.env.VERCEL && chainId === 31337),
      walletConnectConfigured: Boolean(process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID?.trim()),
      cronSecretConfigured: Boolean(
        process.env.CRON_SECRET?.trim() || process.env.SYNC_SECRET?.trim()
      ),
      databaseConfigured: Boolean(
        process.env.DATABASE_URL?.trim()?.startsWith("postgres")
      ),
      authSecretConfigured: Boolean(
        process.env.AUTH_SECRET?.trim() || process.env.NEXTAUTH_SECRET?.trim()
      ),
      emailAuthConfigured: Boolean(
        process.env.DATABASE_URL?.trim()?.startsWith("postgres")
      ),
      googleOAuthConfigured: Boolean(
        process.env.GOOGLE_CLIENT_ID?.trim() &&
          process.env.GOOGLE_CLIENT_SECRET?.trim() &&
          (process.env.AUTH_SECRET?.trim() || process.env.NEXTAUTH_SECRET?.trim()) &&
          process.env.DATABASE_URL?.trim()?.startsWith("postgres")
      ),
    },
    { status: 200 }
  );
}
