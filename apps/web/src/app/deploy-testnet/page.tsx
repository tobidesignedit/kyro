"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Pause,
  Play,
  RefreshCw,
  ShieldAlert,
  Wallet,
} from "lucide-react";
import {
  createPublicClient,
  formatEther,
  formatUnits,
  http,
  toHex,
  type Address,
  type Hex,
} from "viem";
import { robinhoodTestnet } from "@kyro/shared";
import { useKyroAuth } from "@/lib/web3/auth-context";

const TARGET_CHAIN_ID = 46630;
const AUTHORIZED_DEPLOYER =
  "0x13B75f4119Daaa4c86d319244053373C8B1cB399" as const;
const AUTHORIZED_DEPLOYER_LC = AUTHORIZED_DEPLOYER.toLowerCase();
const STORAGE_KEY = "kyro.testnetDeploy.46630.v1";

interface DeployStep {
  index: number;
  nonce: number;
  type: "CREATE" | "CALL";
  title: string;
  description: string;
  contractName: string | null;
  expectedContractAddress: string | null;
  to: string | null;
  value: string;
  data: Hex;
  simulatedGas: number;
}

interface ExpectedDeployment {
  chainId: number;
  usdc: string;
  usdt: string;
  swapRouter: string;
  kyroToken: string;
  timelock: string;
  governor: string;
  treasury: string;
  tierBadge: string;
  tierRegistry: string;
  convictionLock: string;
  rewardsManager: string;
  earningsPoolImpl: string;
  tokenPoolImpl: string;
  poolFactory: string;
  resolutionModule: string;
  entryRouter: string;
}

interface DeployPlan {
  chainId: number;
  chainName: string;
  rpcUrl: string;
  explorerUrl: string;
  deployer: string;
  startingNonce: number;
  totalSimulatedGas: number;
  expectedDeployment: ExpectedDeployment;
  steps: DeployStep[];
}

interface SavedState {
  txHashes: Record<number, string>;
}

const CONTRACT_ENV_MAP: Array<[keyof Omit<ExpectedDeployment, "chainId">, string]> = [
  ["usdc", "NEXT_PUBLIC_USDC_ADDRESS"],
  ["usdt", "NEXT_PUBLIC_USDT_ADDRESS"],
  ["swapRouter", "NEXT_PUBLIC_SWAP_ROUTER_ADDRESS"],
  ["kyroToken", "NEXT_PUBLIC_KYRO_TOKEN_ADDRESS"],
  ["timelock", "NEXT_PUBLIC_TIMELOCK_ADDRESS"],
  ["governor", "NEXT_PUBLIC_GOVERNOR_ADDRESS"],
  ["treasury", "NEXT_PUBLIC_TREASURY_ADDRESS"],
  ["tierBadge", "NEXT_PUBLIC_TIER_BADGE_ADDRESS"],
  ["tierRegistry", "NEXT_PUBLIC_TIER_REGISTRY_ADDRESS"],
  ["convictionLock", "NEXT_PUBLIC_CONVICTION_LOCK_ADDRESS"],
  ["rewardsManager", "NEXT_PUBLIC_REWARDS_MANAGER_ADDRESS"],
  ["earningsPoolImpl", "NEXT_PUBLIC_EARNINGS_POOL_IMPL_ADDRESS"],
  ["tokenPoolImpl", "NEXT_PUBLIC_TOKEN_POOL_IMPL_ADDRESS"],
  ["poolFactory", "NEXT_PUBLIC_POOL_FACTORY_ADDRESS"],
  ["resolutionModule", "NEXT_PUBLIC_RESOLUTION_MODULE_ADDRESS"],
  ["entryRouter", "NEXT_PUBLIC_ENTRY_ROUTER_ADDRESS"],
];

function shortAddr(addr: string | null | undefined): string {
  if (!addr) return "—";
  if (addr.length <= 12) return addr;
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

function loadSavedTxHashes(): Record<number, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<SavedState>;
    if (parsed && typeof parsed.txHashes === "object" && parsed.txHashes) {
      return parsed.txHashes;
    }
    return {};
  } catch {
    return {};
  }
}

function saveTxHashes(txHashes: Record<number, string>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ txHashes }));
  } catch {
    // Ignore storage quota errors
  }
}

export default function DeployTestnetPage() {
  const {
    address,
    isConnected,
    chainId,
    openAuthModal,
    switchToAppChain,
    getWalletClient,
    notify,
  } = useKyroAuth();

  const [plan, setPlan] = useState<DeployPlan | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);
  const [txHashes, setTxHashes] = useState<Record<number, string>>({});

  const [liveBalanceWei, setLiveBalanceWei] = useState<bigint | null>(null);
  const [liveNonce, setLiveNonce] = useState<number | null>(null);
  const [liveGasPriceWei, setLiveGasPriceWei] = useState<bigint | null>(null);
  const [deployedContractCount, setDeployedContractCount] = useState<number>(0);
  const [loadingTelemetry, setLoadingTelemetry] = useState(false);

  const [busyStep, setBusyStep] = useState<number | null>(null);
  const [runningSequence, setRunningSequence] = useState(false);
  const pauseRequestedRef = useRef(false);
  const [failedStep, setFailedStep] = useState<{ index: number; message: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const isAuthorizedWallet =
    Boolean(address) && address!.toLowerCase() === AUTHORIZED_DEPLOYER_LC;
  const isCorrectChain = chainId === TARGET_CHAIN_ID;

  useEffect(() => {
    setTxHashes(loadSavedTxHashes());
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/deploy/testnet-46630-plan.json", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as DeployPlan;
      })
      .then((data) => {
        if (!active) return;
        if (
          data.chainId !== TARGET_CHAIN_ID ||
          data.deployer.toLowerCase() !== AUTHORIZED_DEPLOYER_LC ||
          !Array.isArray(data.steps) ||
          data.steps.length !== 36
        ) {
          throw new Error("Manifest failed integrity check.");
        }
        setPlan(data);
      })
      .catch((err) => {
        if (!active) return;
        setPlanError(err instanceof Error ? err.message : "Failed to load deploy plan.");
      });
    return () => {
      active = false;
    };
  }, []);

  const publicClient = useMemo(() => {
    const rpcUrl = plan?.rpcUrl || "https://rpc.testnet.chain.robinhood.com/rpc";
    return createPublicClient({
      chain: robinhoodTestnet,
      transport: http(rpcUrl, { timeout: 15_000 }),
    });
  }, [plan?.rpcUrl]);

  const refreshTelemetry = useCallback(async () => {
    if (!plan) return null;
    setLoadingTelemetry(true);
    try {
      const [bal, nonce, gasPrice] = await Promise.all([
        publicClient.getBalance({ address: AUTHORIZED_DEPLOYER as Address }),
        publicClient.getTransactionCount({
          address: AUTHORIZED_DEPLOYER as Address,
          blockTag: "latest",
        }),
        publicClient.getGasPrice(),
      ]);
      setLiveBalanceWei(bal);
      setLiveNonce(nonce);
      setLiveGasPriceWei(gasPrice);

      // Verify on-chain bytecode count across all 16 expected addresses
      const addrs = CONTRACT_ENV_MAP.map(
        ([field]) => plan.expectedDeployment[field] as Address
      );
      const codes = await Promise.all(
        addrs.map((addr) =>
          publicClient.getBytecode({ address: addr }).catch(() => undefined)
        )
      );
      const present = codes.filter((c) => Boolean(c && c !== "0x")).length;
      setDeployedContractCount(present);
      return { bal, nonce, gasPrice, present };
    } catch (err) {
      notify(
        err instanceof Error
          ? `RPC check failed: ${err.message.slice(0, 120)}`
          : "Failed to refresh RPC status.",
        "error"
      );
      return null;
    } finally {
      setLoadingTelemetry(false);
    }
  }, [plan, publicClient, notify]);

  useEffect(() => {
    if (!plan) return;
    void refreshTelemetry();
  }, [plan, refreshTelemetry]);

  const totalSteps = plan?.steps.length ?? 36;
  const completedCount = liveNonce !== null ? Math.min(liveNonce, totalSteps) : 0;
  const nextStepIndex = completedCount < totalSteps ? completedCount : null;
  const allComplete =
    plan !== null &&
    liveNonce !== null &&
    liveNonce >= totalSteps &&
    deployedContractCount === 16;

  const estimatedRemainingGas = useMemo(() => {
    if (!plan || nextStepIndex === null) return 0;
    return plan.steps
      .slice(nextStepIndex)
      .reduce((acc, s) => acc + s.simulatedGas, 0);
  }, [plan, nextStepIndex]);

  const estimatedCostEth = useMemo(() => {
    if (!plan || !liveGasPriceWei) return null;
    const wei = BigInt(estimatedRemainingGas) * liveGasPriceWei;
    return Number(formatEther(wei));
  }, [plan, liveGasPriceWei, estimatedRemainingGas]);

  const lowBalance =
    liveBalanceWei !== null &&
    nextStepIndex !== null &&
    liveBalanceWei < 1_000_000_000_000_000n; // < 0.001 ETH

  const executeSingleStep = useCallback(
    async (stepIndex: number): Promise<"confirmed" | "skipped" | "failed"> => {
      if (!plan) return "failed";
      const step = plan.steps[stepIndex];
      if (!step) return "failed";

      setFailedStep(null);
      setBusyStep(stepIndex);

      try {
        if (!isAuthorizedWallet || !address) {
          throw new Error(
            `Connect the authorized deployer wallet (${AUTHORIZED_DEPLOYER}).`
          );
        }
        if (!isCorrectChain) {
          throw new Error("Switch your wallet to Robinhood Chain Testnet (46630).");
        }

        // 1. Re-read live nonce on RPC
        const currentNonce = await publicClient.getTransactionCount({
          address: AUTHORIZED_DEPLOYER as Address,
          blockTag: "latest",
        });
        setLiveNonce(currentNonce);

        if (currentNonce > step.nonce) {
          return "skipped";
        }
        if (currentNonce < step.nonce) {
          throw new Error(
            `Nonce mismatch: on-chain nonce is ${currentNonce}, expected ${step.nonce}. Complete earlier steps first.`
          );
        }

        // 2. Pre-flight simulation via estimateGas (+ eth_call for CALL steps)
        let estimatedGas: bigint;
        try {
          if (step.type === "CALL" && step.to) {
            await publicClient.call({
              account: address,
              to: step.to as Address,
              data: step.data,
              value: 0n,
            });
          }
          estimatedGas = await publicClient.estimateGas({
            account: address,
            ...(step.type === "CALL" && step.to ? { to: step.to as Address } : {}),
            data: step.data,
            value: 0n,
          });
        } catch (simErr) {
          const msg =
            simErr instanceof Error ? simErr.message : "Pre-flight simulation reverted.";
          throw new Error(`Simulation failed (wallet not prompted): ${msg.slice(0, 220)}`);
        }

        const gasLimit =
          estimatedGas > 0n
            ? (estimatedGas * 120n) / 100n
            : BigInt(Math.ceil(step.simulatedGas * 1.3));

        // 3. Request signature via connected EIP-1193 wallet (omit `to` for CREATE!)
        const walletClient = await getWalletClient();
        if (!walletClient) {
          throw new Error("Wallet provider unavailable. Reconnect MetaMask/Rabby.");
        }

        const txParams: Record<string, string> = {
          from: address,
          data: step.data,
          value: step.value || "0x0",
          gas: toHex(gasLimit),
        };
        if (step.type === "CALL" && step.to) {
          txParams.to = step.to;
        }

        const txHash = (await walletClient.request({
          method: "eth_sendTransaction",
          params: [txParams],
        })) as Hex;

        if (!txHash || !/^0x[0-9a-fA-F]{64}$/.test(txHash)) {
          throw new Error("Wallet did not return a valid transaction hash.");
        }

        // Persist immediately so reloads remember the hash
        setTxHashes((prev) => {
          const next = { ...prev, [step.index]: txHash };
          saveTxHashes(next);
          return next;
        });

        // 4. Wait for receipt and verify status + deterministic CREATE address
        const receipt = await publicClient.waitForTransactionReceipt({
          hash: txHash,
          timeout: 120_000,
        });
        if (receipt.status !== "success") {
          throw new Error(`Transaction reverted on-chain (${shortAddr(txHash)}).`);
        }

        if (step.type === "CREATE" && step.expectedContractAddress) {
          const got = receipt.contractAddress?.toLowerCase();
          const want = step.expectedContractAddress.toLowerCase();
          if (got !== want) {
            throw new Error(
              `CREATE address mismatch! Expected ${step.expectedContractAddress}, got ${receipt.contractAddress ?? "none"}. Halting immediately.`
            );
          }
        }

        await refreshTelemetry();
        notify(`Step ${step.index + 1}/36 confirmed: ${step.title}`, "success");
        return "confirmed";
      } catch (err) {
        const message =
          err instanceof Error ? err.message.slice(0, 260) : "Transaction failed.";
        setFailedStep({ index: stepIndex, message });
        notify(`Step ${stepIndex + 1} stopped: ${message}`, "error");
        return "failed";
      } finally {
        setBusyStep(null);
      }
    },
    [
      plan,
      isAuthorizedWallet,
      address,
      isCorrectChain,
      publicClient,
      getWalletClient,
      refreshTelemetry,
      notify,
    ]
  );

  const handleRunSequence = async () => {
    if (!plan || nextStepIndex === null) return;
    pauseRequestedRef.current = false;
    setRunningSequence(true);
    try {
      for (let i = nextStepIndex; i < plan.steps.length; i++) {
        if (pauseRequestedRef.current) {
          notify("Sequence paused.", "info");
          break;
        }
        const outcome = await executeSingleStep(i);
        if (outcome === "failed") {
          break;
        }
      }
    } finally {
      setRunningSequence(false);
      pauseRequestedRef.current = false;
    }
  };

  const deploymentsJson = useMemo(() => {
    if (!plan) return "";
    return JSON.stringify(plan.expectedDeployment, null, 2);
  }, [plan]);

  const vercelEnvText = useMemo(() => {
    if (!plan) return "";
    const lines = CONTRACT_ENV_MAP.map(
      ([field, envKey]) => `${envKey}=${plan.expectedDeployment[field]}`
    );
    lines.push(`NEXT_PUBLIC_ADMIN_ADDRESS=${AUTHORIZED_DEPLOYER}`);
    return lines.join("\n");
  }, [plan]);

  const chatSummaryText = useMemo(() => {
    if (!plan) return "";
    const txLines = plan.steps.map(
      (s) =>
        `${String(s.index).padStart(2, "0")} ${s.type} ${s.title}: ${
          txHashes[s.index] ?? "(confirmed on-chain; hash not in localStorage)"
        }`
    );
    return [
      "Kyro Robinhood Chain Testnet (46630) deployment complete.",
      "",
      "deployments/46630.json:",
      deploymentsJson,
      "",
      "Transaction hashes:",
      ...txLines,
    ].join("\n");
  }, [plan, deploymentsJson, txHashes]);

  const copyText = async (key: string, value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      notify(`Copied ${label}.`, "success");
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      notify("Clipboard copy failed — select and copy manually.", "error");
    }
  };

  const canSign =
    Boolean(plan) &&
    isConnected &&
    isAuthorizedWallet &&
    isCorrectChain &&
    nextStepIndex !== null &&
    busyStep === null &&
    !runningSequence;

  return (
    <div className="mx-auto max-w-[1280px] space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#F4C46B]">
            Authorized Testnet Deployer Only · Chain 46630
          </p>
          <h1 className="mt-1 text-[28px] font-bold leading-tight tracking-[-0.02em] text-[#F3F6F9]">
            Testnet Contract Deploy Console
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#A5B4C8]">
            Executes the exact 36-transaction <code className="font-mono text-[#F3F6F9]">DeployKyro.s.sol</code>{" "}
            sequence via your connected browser wallet. Every step is simulated on-chain before MetaMask/Rabby is prompted. No private keys ever leave your wallet.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void refreshTelemetry()}
          disabled={loadingTelemetry || !plan}
          className="kyro-btn-secondary shrink-0"
        >
          <RefreshCw
            className={`h-4 w-4 ${loadingTelemetry ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          Refresh RPC
        </button>
      </div>

      {planError && (
        <div
          role="alert"
          className="rounded-[12px] border border-[rgba(220,38,38,0.42)] bg-[rgba(220,38,38,0.10)] p-4 text-sm text-[#FCA5A5]"
        >
          Failed to load deploy manifest: {planError}
        </div>
      )}

      {/* Telemetry Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="kyro-card p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.04em] text-[#8A9AB0]">
            Authorized Deployer
          </p>
          <p className="mt-1 font-mono text-sm font-semibold text-[#F3F6F9] tabular-nums">
            {shortAddr(AUTHORIZED_DEPLOYER)}
          </p>
          <p className="mt-1 text-xs text-[#A5B4C8]">
            Connected: {address ? shortAddr(address) : "Not connected"}
          </p>
        </div>
        <div className="kyro-card p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.04em] text-[#8A9AB0]">
            Live Balance / Gas
          </p>
          <p className="mt-1 font-mono text-sm font-semibold text-[#F3F6F9] tabular-nums">
            {liveBalanceWei !== null
              ? `${Number(formatEther(liveBalanceWei)).toFixed(6)} ETH`
              : "—"}
          </p>
          <p className="mt-1 font-mono text-xs text-[#A5B4C8] tabular-nums">
            Gas: {liveGasPriceWei !== null ? `${formatUnits(liveGasPriceWei, 9)} gwei` : "—"}
            {estimatedCostEth !== null
              ? ` · Est. rem: ~${estimatedCostEth.toFixed(6)} ETH`
              : ""}
          </p>
        </div>
        <div className="kyro-card p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.04em] text-[#8A9AB0]">
            Live Nonce / Progress
          </p>
          <p className="mt-1 font-mono text-sm font-semibold text-[#F3F6F9] tabular-nums">
            Nonce {liveNonce ?? "—"} · {completedCount} / {totalSteps}
          </p>
          <p className="mt-1 text-xs text-[#A5B4C8]">
            Resumes automatically from on-chain nonce
          </p>
        </div>
        <div className="kyro-card p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.04em] text-[#8A9AB0]">
            Verified Bytecode
          </p>
          <p
            className={`mt-1 font-mono text-sm font-semibold tabular-nums ${
              deployedContractCount === 16 ? "text-[#5CE08B]" : "text-[#F3F6F9]"
            }`}
          >
            {deployedContractCount} / 16 contracts
          </p>
          <p className="mt-1 text-xs text-[#A5B4C8]">
            Chain {TARGET_CHAIN_ID} (Testnet)
          </p>
        </div>
      </div>

      {/* Safety Gates */}
      {!isConnected && (
        <div className="kyro-card-accent flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Wallet className="mt-0.5 h-5 w-5 shrink-0 text-[#5CE08B]" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold text-[#F3F6F9]">
                Connect authorized deployer wallet
              </h2>
              <p className="mt-0.5 text-sm text-[#A5B4C8]">
                Connect MetaMask or Rabby with account{" "}
                <code className="font-mono text-[#F3F6F9]">{AUTHORIZED_DEPLOYER}</code>{" "}
                on Robinhood Chain Testnet (46630).
              </p>
            </div>
          </div>
          <button type="button" onClick={openAuthModal} className="kyro-btn-primary shrink-0">
            Connect Wallet
          </button>
        </div>
      )}

      {isConnected && !isAuthorizedWallet && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-[12px] border border-[rgba(220,38,38,0.42)] bg-[rgba(220,38,38,0.10)] p-4 text-sm text-[#FCA5A5]"
        >
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Unauthorized wallet connected</p>
            <p className="mt-1 text-xs text-[#F3F6F9]">
              This page is gated to the authorized testnet deployer{" "}
              <code className="font-mono">{AUTHORIZED_DEPLOYER}</code>. You are connected as{" "}
              <code className="font-mono">{address}</code>. Switch accounts in MetaMask/Rabby to enable signing.
            </p>
          </div>
        </div>
      )}

      {isConnected && isAuthorizedWallet && !isCorrectChain && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-[12px] border border-[rgba(240,178,74,0.42)] bg-[rgba(240,178,74,0.10)] p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5 text-sm text-[#F4C46B]">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">Wrong network (chain {chainId})</p>
              <p className="text-xs text-[#F3F6F9]">
                Switch your wallet to Robinhood Chain Testnet (chain 46630) before signing.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void switchToAppChain()}
            className="kyro-btn-primary shrink-0"
          >
            Switch to 46630
          </button>
        </div>
      )}

      {lowBalance && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-[12px] border border-[rgba(240,178,74,0.42)] bg-[rgba(240,178,74,0.10)] p-4 text-sm text-[#F4C46B]"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <p>
            Low testnet balance ({liveBalanceWei ? formatEther(liveBalanceWei) : "0"} ETH). Claim more from the{" "}
            <a
              href="https://faucet.testnet.chain.robinhood.com/"
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-2 hover:text-white"
            >
              official Robinhood Chain Testnet faucet
            </a>
            .
          </p>
        </div>
      )}

      {failedStep && (
        <div
          role="alert"
          className="rounded-[12px] border border-[rgba(220,38,38,0.42)] bg-[rgba(220,38,38,0.10)] p-4 text-sm text-[#FCA5A5]"
        >
          <p className="font-semibold">Step {failedStep.index + 1} halted</p>
          <p className="mt-1 font-mono text-xs break-words text-[#F3F6F9]">
            {failedStep.message}
          </p>
        </div>
      )}

      {/* Action Controls */}
      {plan && nextStepIndex !== null && (
        <div className="kyro-card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.04em] text-[#8A9AB0]">
              Next Step · Nonce {nextStepIndex}
            </p>
            <h2 className="mt-1 text-base font-semibold text-[#F3F6F9]">
              {nextStepIndex + 1}/36 — {plan.steps[nextStepIndex].title}
            </h2>
            <p className="mt-0.5 text-sm text-[#A5B4C8]">
              {plan.steps[nextStepIndex].description}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
            <button
              type="button"
              disabled={!canSign}
              onClick={() => void executeSingleStep(nextStepIndex)}
              className="kyro-btn-secondary"
            >
              {busyStep === nextStepIndex
                ? "Simulating / Signing..."
                : `Simulate & Sign Next (${nextStepIndex + 1}/36)`}
            </button>

            {!runningSequence ? (
              <button
                type="button"
                disabled={!canSign}
                onClick={() => void handleRunSequence()}
                className="kyro-btn-primary"
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                Run Guided Sequence ({totalSteps - nextStepIndex})
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  pauseRequestedRef.current = true;
                  notify("Will pause after current transaction finishes.", "info");
                }}
                className="kyro-btn-miss"
              >
                <Pause className="h-4 w-4" aria-hidden="true" />
                Pause After Current Tx
              </button>
            )}
          </div>
        </div>
      )}

      {/* Completion & Export Card */}
      {allComplete && plan && (
        <section className="kyro-card-accent space-y-4 p-6" aria-labelledby="deploy-done-heading">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-6 w-6 text-[#5CE08B]" aria-hidden="true" />
              <div>
                <h2 id="deploy-done-heading" className="text-lg font-bold text-[#F3F6F9]">
                  All 36 Transactions Confirmed &amp; 16/16 Contracts Verified On-Chain
                </h2>
                <p className="text-xs text-[#A5B4C8]">
                  Copy the summary below and paste it back into chat so deployments/46630.json and Vercel env vars can be wired immediately.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void copyText("json", deploymentsJson, "deployments/46630.json")}
                className="kyro-btn-secondary text-xs"
              >
                {copiedKey === "json" ? <Check className="h-4 w-4 text-[#5CE08B]" /> : <Copy className="h-4 w-4" />}
                Copy deployments/46630.json
              </button>
              <button
                type="button"
                onClick={() => void copyText("env", vercelEnvText, "Vercel env vars")}
                className="kyro-btn-secondary text-xs"
              >
                {copiedKey === "env" ? <Check className="h-4 w-4 text-[#5CE08B]" /> : <Copy className="h-4 w-4" />}
                Copy Vercel Env Vars
              </button>
              <button
                type="button"
                onClick={() => void copyText("summary", chatSummaryText, "Summary for Chat")}
                className="kyro-btn-primary text-xs"
              >
                {copiedKey === "summary" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                Copy Summary for Chat
              </button>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.04em] text-[#8A9AB0]">
                deployments/46630.json
              </p>
              <pre className="max-h-72 overflow-auto rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#0B0E12] p-3 font-mono text-xs text-[#F3F6F9]">
                {deploymentsJson}
              </pre>
            </div>
            <div>
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.04em] text-[#8A9AB0]">
                Vercel Production Env Vars (17)
              </p>
              <pre className="max-h-72 overflow-auto rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#0B0E12] p-3 font-mono text-xs text-[#F3F6F9]">
                {vercelEnvText}
              </pre>
            </div>
          </div>
        </section>
      )}

      {/* 36-Step Checklist Table */}
      {plan && (
        <section className="space-y-3" aria-labelledby="steps-heading">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="steps-heading" className="text-lg font-semibold text-[#F3F6F9]">
              Deployment Sequence ({plan.steps.length} transactions ·{" "}
              {plan.totalSimulatedGas.toLocaleString()} simulated gas)
            </h2>
            <a
              href="/deploy/testnet-46630-plan.json"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#A5B4C8] underline decoration-white/25 underline-offset-2 hover:text-[#F3F6F9]"
            >
              Inspect raw unsigned manifest
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>

          <div className="table-wrapper" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th scope="col">Step</th>
                  <th scope="col">Status</th>
                  <th scope="col">Action</th>
                  <th scope="col">Target / Expected Addr</th>
                  <th scope="col">Sim Gas</th>
                  <th scope="col">Tx</th>
                </tr>
              </thead>
              <tbody>
                {plan.steps.map((step) => {
                  const isConfirmed = liveNonce !== null && step.nonce < liveNonce;
                  const isNext = nextStepIndex === step.index;
                  const isBusy = busyStep === step.index;
                  const isFailed = failedStep?.index === step.index;
                  const txHash = txHashes[step.index];
                  const addr = step.type === "CREATE" ? step.expectedContractAddress : step.to;

                  return (
                    <tr
                      key={step.index}
                      style={
                        {
                          "--label-2": '"Status"',
                          "--label-3": '"Action"',
                          "--label-4": '"Target / Expected Addr"',
                          "--label-5": '"Sim Gas"',
                          "--label-6": '"Tx"',
                        } as React.CSSProperties
                      }
                    >
                      <th scope="row" className="font-mono text-xs tabular-nums text-[#F3F6F9]">
                        #{String(step.index + 1).padStart(2, "0")}
                        <span className="ml-1.5 text-[#8A9AB0]">n:{step.nonce}</span>
                      </th>
                      <td className="text-xs font-semibold">
                        {isConfirmed ? (
                          <span className="text-[#5CE08B]">Confirmed</span>
                        ) : isBusy ? (
                          <span className="text-[#38BDF8]">Signing…</span>
                        ) : isFailed ? (
                          <span className="text-[#F87171]">Failed</span>
                        ) : isNext ? (
                          <span className="text-[#F4C46B]">Next</span>
                        ) : (
                          <span className="text-[#8A9AB0]">Pending</span>
                        )}
                      </td>
                      <td>
                        <div className="min-w-[220px]">
                          <p className="text-sm font-semibold text-[#F3F6F9]">
                            {step.title}
                          </p>
                          <p className="mt-0.5 text-xs text-[#A5B4C8]">
                            {step.description}
                          </p>
                        </div>
                      </td>
                      <td className="font-mono text-xs tabular-nums text-[#A5B4C8]">
                        {addr ? (
                          <a
                            href={`${plan.explorerUrl}/address/${addr}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 hover:text-[#F3F6F9] hover:underline"
                          >
                            {step.type === "CREATE" ? "new " : ""}
                            {shortAddr(addr)}
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="font-mono text-xs tabular-nums text-[#A5B4C8]">
                        {step.simulatedGas.toLocaleString()}
                      </td>
                      <td className="font-mono text-xs tabular-nums">
                        {txHash ? (
                          <a
                            href={`${plan.explorerUrl}/tx/${txHash}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[#38BDF8] hover:underline"
                          >
                            {shortAddr(txHash)}
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        ) : (
                          <span className="text-[#8A9AB0]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
