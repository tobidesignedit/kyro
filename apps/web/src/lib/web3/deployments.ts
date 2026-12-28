import {
  getDeploymentByChainId,
  type KyroDeploymentAddresses,
} from "@kyro/shared";

const ADDR_RE = /^0x[0-9a-fA-F]{40}$/;

function pickAddr(
  envVal: string | undefined,
  fallback?: string
): `0x${string}` | null {
  const fromEnv = envVal?.trim();
  if (fromEnv && ADDR_RE.test(fromEnv)) return fromEnv as `0x${string}`;
  if (fallback && ADDR_RE.test(fallback)) return fallback as `0x${string}`;
  return null;
}

/**
 * Resolves the active Kyro deployment addresses for a chain ID.
 * Uses static `process.env.NEXT_PUBLIC_*` reads so Next.js inlines them into
 * client bundles, falling back to generated `packages/shared/src/generated/deployments.ts`
 * entries (e.g. local 31337). Returns undefined if required core contracts are unset.
 */
export function resolveDeploymentAddresses(
  chainId: number
): KyroDeploymentAddresses | undefined {
  const base = getDeploymentByChainId(chainId);

  const usdc = pickAddr(process.env.NEXT_PUBLIC_USDC_ADDRESS, base?.usdc);
  const kyroToken = pickAddr(
    process.env.NEXT_PUBLIC_KYRO_TOKEN_ADDRESS,
    base?.kyroToken
  );
  const poolFactory = pickAddr(
    process.env.NEXT_PUBLIC_POOL_FACTORY_ADDRESS,
    base?.poolFactory
  );
  const resolutionModule = pickAddr(
    process.env.NEXT_PUBLIC_RESOLUTION_MODULE_ADDRESS,
    base?.resolutionModule
  );
  const entryRouter = pickAddr(
    process.env.NEXT_PUBLIC_ENTRY_ROUTER_ADDRESS,
    base?.entryRouter
  );

  if (!usdc || !kyroToken || !poolFactory || !resolutionModule || !entryRouter) {
    return undefined;
  }

  const zero = "0x0000000000000000000000000000000000000000" as `0x${string}`;

  return {
    chainId,
    usdc,
    usdt: pickAddr(process.env.NEXT_PUBLIC_USDT_ADDRESS, base?.usdt) ?? zero,
    swapRouter:
      pickAddr(process.env.NEXT_PUBLIC_SWAP_ROUTER_ADDRESS, base?.swapRouter) ??
      zero,
    kyroToken,
    timelock:
      pickAddr(process.env.NEXT_PUBLIC_TIMELOCK_ADDRESS, base?.timelock) ?? zero,
    governor:
      pickAddr(process.env.NEXT_PUBLIC_GOVERNOR_ADDRESS, base?.governor) ?? zero,
    treasury:
      pickAddr(process.env.NEXT_PUBLIC_TREASURY_ADDRESS, base?.treasury) ?? zero,
    tierBadge:
      pickAddr(process.env.NEXT_PUBLIC_TIER_BADGE_ADDRESS, base?.tierBadge) ??
      zero,
    tierRegistry:
      pickAddr(
        process.env.NEXT_PUBLIC_TIER_REGISTRY_ADDRESS,
        base?.tierRegistry
      ) ?? zero,
    convictionLock:
      pickAddr(
        process.env.NEXT_PUBLIC_CONVICTION_LOCK_ADDRESS,
        base?.convictionLock
      ) ?? zero,
    rewardsManager:
      pickAddr(
        process.env.NEXT_PUBLIC_REWARDS_MANAGER_ADDRESS,
        base?.rewardsManager
      ) ?? zero,
    earningsPoolImpl:
      pickAddr(
        process.env.NEXT_PUBLIC_EARNINGS_POOL_IMPL_ADDRESS,
        base?.earningsPoolImpl
      ) ?? zero,
    tokenPoolImpl:
      pickAddr(
        process.env.NEXT_PUBLIC_TOKEN_POOL_IMPL_ADDRESS,
        base?.tokenPoolImpl
      ) ?? zero,
    poolFactory,
    resolutionModule,
    entryRouter,
  };
}
