import {
  DISPUTE_BOND_USDC,
  KYRO_DECIMALS,
  USDC_DECIMALS,
  USDT_DECIMALS,
  entryRouterAbi,
  mockERC20Abi,
  resolutionModuleAbi,
  type PoolDTO,
  earningsPoolAbi,
  tokenPoolAbi,
} from "@kyro/shared";
import { parseEther, parseUnits, type Address } from "viem";
import { createKyroPublicClient, getActiveDeployment } from "./wagmi-config";

export type FundingAsset = "USDC" | "USDT" | "ETH" | "KYRO";

export function formatShortError(err: unknown): string {
  if (!err) return "Transaction failed.";
  const msg =
    typeof err === "object" && "shortMessage" in err && typeof (err as any).shortMessage === "string"
      ? (err as any).shortMessage
      : err instanceof Error
        ? err.message
        : String(err);
  return msg.replace(/\n+/g, " ").slice(0, 140);
}

export async function ensureErc20Allowance(opts: {
  walletClient: any;
  chainId: number;
  owner: Address;
  token: Address;
  spender: Address;
  amount: bigint;
}): Promise<void> {
  const publicClient = createKyroPublicClient(opts.chainId);
  const allowance = (await publicClient.readContract({
    address: opts.token,
    abi: mockERC20Abi,
    functionName: "allowance",
    args: [opts.owner, opts.spender],
  })) as bigint;

  if (allowance >= opts.amount) return;

  const hash = await opts.walletClient.writeContract({
    address: opts.token,
    abi: mockERC20Abi,
    functionName: "approve",
    args: [opts.spender, opts.amount],
  });
  await publicClient.waitForTransactionReceipt({ hash });
}

export async function executePlaceBet(opts: {
  walletClient: any;
  chainId: number;
  owner: Address;
  pool: PoolDTO;
  isBeat: boolean;
  fundingAsset: FundingAsset;
  amountInput: number;
}): Promise<string> {
  const deployment = getActiveDeployment(opts.chainId);
  if (!deployment) {
    throw new Error("Contracts are not deployed on the active chain.");
  }

  const publicClient = createKyroPublicClient(opts.chainId);
  const poolAddress = opts.pool.address as Address;

  if (opts.fundingAsset === "KYRO" || opts.pool.poolType === "token") {
    const amount = parseUnits(String(opts.amountInput), KYRO_DECIMALS);
    await ensureErc20Allowance({
      walletClient: opts.walletClient,
      chainId: opts.chainId,
      owner: opts.owner,
      token: deployment.kyroToken,
      spender: deployment.entryRouter,
      amount,
    });
    const hash = await opts.walletClient.writeContract({
      address: deployment.entryRouter,
      abi: entryRouterAbi,
      functionName: "betWithKYRO",
      args: [poolAddress, opts.isBeat, amount],
    });
    await publicClient.waitForTransactionReceipt({ hash });
    return hash;
  }

  if (opts.fundingAsset === "USDC") {
    const amount = parseUnits(String(opts.amountInput), USDC_DECIMALS);
    await ensureErc20Allowance({
      walletClient: opts.walletClient,
      chainId: opts.chainId,
      owner: opts.owner,
      token: deployment.usdc,
      spender: deployment.entryRouter,
      amount,
    });
    const hash = await opts.walletClient.writeContract({
      address: deployment.entryRouter,
      abi: entryRouterAbi,
      functionName: "betWithUSDC",
      args: [poolAddress, opts.isBeat, amount],
    });
    await publicClient.waitForTransactionReceipt({ hash });
    return hash;
  }

  if (opts.fundingAsset === "USDT") {
    const amount = parseUnits(String(opts.amountInput), USDT_DECIMALS);
    // Apply 1% slippage buffer on peg swap
    const minUsdcOut = (amount * 99n) / 100n;
    await ensureErc20Allowance({
      walletClient: opts.walletClient,
      chainId: opts.chainId,
      owner: opts.owner,
      token: deployment.usdt,
      spender: deployment.entryRouter,
      amount,
    });
    const hash = await opts.walletClient.writeContract({
      address: deployment.entryRouter,
      abi: entryRouterAbi,
      functionName: "betWithUSDT",
      args: [poolAddress, opts.isBeat, amount, minUsdcOut],
    });
    await publicClient.waitForTransactionReceipt({ hash });
    return hash;
  }

  // ETH auto-swap path (default mock rate ~$3,000/ETH with 2% slippage tolerance)
  const ethWei = parseEther(String(opts.amountInput));
  const minUsdcOut = parseUnits(
    String(Math.max(0, Math.floor(opts.amountInput * 2900 * 0.98))),
    USDC_DECIMALS
  );
  const hash = await opts.walletClient.writeContract({
    address: deployment.entryRouter,
    abi: entryRouterAbi,
    functionName: "betWithETH",
    args: [poolAddress, opts.isBeat, minUsdcOut],
    value: ethWei,
  });
  await publicClient.waitForTransactionReceipt({ hash });
  return hash;
}

export async function executeClaimAll(opts: {
  walletClient: any;
  chainId: number;
  poolAddresses: Address[];
}): Promise<string> {
  const deployment = getActiveDeployment(opts.chainId);
  if (!deployment) {
    throw new Error("Contracts are not deployed on the active chain.");
  }
  const publicClient = createKyroPublicClient(opts.chainId);
  const hash = await opts.walletClient.writeContract({
    address: deployment.entryRouter,
    abi: entryRouterAbi,
    functionName: "claimAll",
    args: [opts.poolAddresses],
  });
  await publicClient.waitForTransactionReceipt({ hash });
  return hash;
}

export async function executeClaimSingle(opts: {
  walletClient: any;
  chainId: number;
  poolAddress: Address;
  poolType: "standard" | "token";
  isRefund: boolean;
}): Promise<string> {
  const publicClient = createKyroPublicClient(opts.chainId);
  const hash = await opts.walletClient.writeContract({
    address: opts.poolAddress,
    abi: opts.poolType === "token" ? tokenPoolAbi : earningsPoolAbi,
    functionName: opts.isRefund ? "claimRefund" : "claimPayout",
  });
  await publicClient.waitForTransactionReceipt({ hash });
  return hash;
}

export async function executeDisputeOutcome(opts: {
  walletClient: any;
  chainId: number;
  owner: Address;
  poolAddress: Address;
  reason: string;
}): Promise<string> {
  const deployment = getActiveDeployment(opts.chainId);
  if (!deployment) {
    throw new Error("Contracts are not deployed on the active chain.");
  }
  const bondAmount = parseUnits(String(DISPUTE_BOND_USDC), USDC_DECIMALS);
  await ensureErc20Allowance({
    walletClient: opts.walletClient,
    chainId: opts.chainId,
    owner: opts.owner,
    token: deployment.usdc,
    spender: deployment.resolutionModule,
    amount: bondAmount,
  });
  const publicClient = createKyroPublicClient(opts.chainId);
  const hash = await opts.walletClient.writeContract({
    address: deployment.resolutionModule,
    abi: resolutionModuleAbi,
    functionName: "disputeOutcome",
    args: [opts.poolAddress, opts.reason.trim()],
  });
  await publicClient.waitForTransactionReceipt({ hash });
  return hash;
}

export async function executeFinalizeOutcome(opts: {
  walletClient: any;
  chainId: number;
  poolAddress: Address;
}): Promise<string> {
  const deployment = getActiveDeployment(opts.chainId);
  if (!deployment) {
    throw new Error("Contracts are not deployed on the active chain.");
  }
  const publicClient = createKyroPublicClient(opts.chainId);
  const hash = await opts.walletClient.writeContract({
    address: deployment.resolutionModule,
    abi: resolutionModuleAbi,
    functionName: "finalizeOutcome",
    args: [opts.poolAddress],
  });
  await publicClient.waitForTransactionReceipt({ hash });
  return hash;
}

export async function executeCancelStalePool(opts: {
  walletClient: any;
  chainId: number;
  poolAddress: Address;
  poolType: "standard" | "token";
}): Promise<string> {
  const publicClient = createKyroPublicClient(opts.chainId);
  const hash = await opts.walletClient.writeContract({
    address: opts.poolAddress,
    abi: opts.poolType === "token" ? tokenPoolAbi : earningsPoolAbi,
    functionName: "cancelStalePool",
  });
  await publicClient.waitForTransactionReceipt({ hash });
  return hash;
}

export async function triggerIndexerSync(): Promise<void> {
  try {
    await fetch("/api/sync", { method: "POST" });
  } catch {
    // Non-blocking sync
  }
}
