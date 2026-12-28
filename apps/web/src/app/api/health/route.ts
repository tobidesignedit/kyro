import { DEFAULT_CHAIN_ID, getChainById } from "@kyro/shared";
import { NextResponse } from "next/server";
import { createPublicClient, http } from "viem";
import { getDatabaseStatus, getKyroStore, isSeedDataEnabled } from "@/lib/db";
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
  let poolCount = 0;
  try {
    const store = await getKyroStore();
    storageMode = store.getStorageMode();
    const pools = await store.listPools();
    poolCount = pools.length;
  } catch {
    storageMode = "error";
  }

  const earningsSource = process.env.FINNHUB_API_KEY
    ? "finnhub"
    : process.env.FMP_API_KEY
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
      databaseStatus: getDatabaseStatus(),
      poolCount,
      seedDataEnabled: isSeedDataEnabled(),
      earningsSource,
      faucetEnabled: Boolean(!process.env.VERCEL && chainId === 31337),
      walletConnectConfigured: Boolean(process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID?.trim()),
      databaseConfigured: Boolean(
        process.env.DATABASE_URL?.trim()?.startsWith("postgres")
      ),
    },
    { status: 200 }
  );
}
