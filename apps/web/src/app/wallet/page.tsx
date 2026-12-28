"use client";

import { getRpcUrlForChain } from "@/lib/web3/wagmi-config";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  Copy,
  Droplets,
  ExternalLink,
  Lock,
  ShieldCheck,
  Unlock,
  Wallet,
  X,
} from "lucide-react";
import {
  createPublicClient,
  formatUnits,
  http,
  isAddress,
  parseEther,
  parseUnits,
} from "viem";
import {
  CONVICTION_CAP_BPS,
  CONVICTION_FULL_STAKE_KYRO,
  CONVICTION_MIN_DAYS,
  calculateConvictionMultiplierBps,
  convictionLockAbi,
  formatAddress,
  formatCountdown,
  formatKyro,
  formatUsdc,
  getChainById,
  getDeploymentByChainId,
  getExplorerAddressUrl,
  getExplorerTxUrl,
  kyroTokenAbi,
  mockERC20Abi,
  mockSwapRouterAbi,
  rewardsManagerAbi,
  type ActivityItemDTO,
  type ConvictionLockDTO,
  type FaucetResponseDTO,
} from "@kyro/shared";
import { useKyroAuth } from "@/lib/web3/auth-context";
import { TierBadgeIcon } from "@/components/brand/TierBadgeIcon";

type ModalKind = "swap" | "faucet" | "deposit" | "withdraw" | "lock" | null;
type SwapAsset = "ETH" | "USDT";
type WithdrawAsset = "USDC" | "USDT" | "ETH" | "KYRO";

const DURATION_PRESETS = [7, 14, 30, 90] as const;

function attachLightDismissFallback(
  dialog: HTMLDialogElement | null,
  event: React.MouseEvent<HTMLDialogElement>
) {
  if (!dialog) return;
  if ("closedBy" in HTMLDialogElement.prototype) return;
  if (event.target !== dialog) return;
  const rect = dialog.getBoundingClientRect();
  const inside =
    rect.top <= event.clientY &&
    event.clientY <= rect.top + rect.height &&
    rect.left <= event.clientX &&
    event.clientX <= rect.left + rect.width;
  if (!inside) dialog.close();
}

export default function WalletPage() {
  const {
    address,
    isConnected,
    chainId,
    mode,
    tierProfile,
    userDashboard,
    openAuthModal,
    refreshUser,
    getWalletClient,
    notify,
    demoBalancesOverride,
    updateDemoBalances,
    contractsReady,
  } = useKyroAuth();

  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));
  const [activeModal, setActiveModal] = useState<ModalKind>(null);
  const [copied, setCopied] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Swap state
  const [swapAsset, setSwapAsset] = useState<SwapAsset>("ETH");
  const [swapAmount, setSwapAmount] = useState("0.25");
  const [slippagePct, setSlippagePct] = useState("0.5");
  const [ethPriceUsd, setEthPriceUsd] = useState(3200);

  // Faucet state
  const [lastFaucetResult, setLastFaucetResult] = useState<FaucetResponseDTO | null>(null);

  // Withdraw state
  const [withdrawAsset, setWithdrawAsset] = useState<WithdrawAsset>("USDC");
  const [withdrawTo, setWithdrawTo] = useState("");
  const [withdrawAmount, setWithdrawAmount] = useState("100");

  // Lock state
  const [lockAmount, setLockAmount] = useState("2500");
  const [lockDays, setLockDays] = useState<number>(30);
  const [localLocks, setLocalLocks] = useState<ConvictionLockDTO[]>([]);
  const [unlockedLocalIds, setUnlockedLocalIds] = useState<Record<string, boolean>>({});
  const [claimedBonusLocks, setClaimedBonusLocks] = useState<Record<string, boolean>>({});
  const [localActivity, setLocalActivity] = useState<ActivityItemDTO[]>([]);

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const deployment = useMemo(() => getDeploymentByChainId(chainId), [chainId]);
  const chain = useMemo(() => getChainById(chainId), [chainId]);
  const isLiveTxReady = Boolean(contractsReady && mode === "live" && isConnected && deployment);

  useEffect(() => {
    const timer = window.setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Load live ETH/USDC rate from MockSwapRouter if deployed
  useEffect(() => {
    if (!isLiveTxReady || !deployment || !chain) return;
    let cancelled = false;
    const rpc = getRpcUrlForChain(chain.id);
    const client = createPublicClient({ chain, transport: http(rpc) });
    client
      .readContract({
        address: deployment.swapRouter,
        abi: mockSwapRouterAbi,
        functionName: "ethPriceUsdc",
      })
      .then((price) => {
        if (!cancelled && typeof price === "bigint" && price > 0n) {
          setEthPriceUsd(Number(formatUnits(price, 6)));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isLiveTxReady, deployment, chain]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (activeModal && !dialog.open) {
      dialog.showModal();
    } else if (!activeModal && dialog.open) {
      dialog.close();
    }
  }, [activeModal]);

  const balances = useMemo(() => {
    const base = userDashboard?.balances ?? {
      eth: 0,
      usdc: 0,
      usdt: 0,
      kyro: 0,
      isDemo: mode !== "live",
    };
    if (demoBalancesOverride) {
      return {
        ...base,
        ...demoBalancesOverride,
      };
    }
    return base;
  }, [userDashboard?.balances, demoBalancesOverride, mode]);

  const bonusBackPct = ((tierProfile?.bonusBackBps ?? 500) / 100).toFixed(0);
  const convictionBps = useMemo(() => {
    const existingActive = [
      ...(userDashboard?.convictionLocks ?? []),
      ...localLocks,
    ]
      .filter((l) => !l.unlocked && !unlockedLocalIds[l.lockId] && l.unlockTime > nowSec)
      .reduce((sum, l) => sum + l.amountKyro, 0);
    return calculateConvictionMultiplierBps(
      BigInt(Math.round(existingActive)) * 10n ** 18n,
      CONVICTION_CAP_BPS,
      BigInt(CONVICTION_FULL_STAKE_KYRO) * 10n ** 18n
    );
  }, [userDashboard?.convictionLocks, localLocks, unlockedLocalIds, nowSec]);

  const projectedConvictionLocks = useMemo(() => {
    const baseLocks = userDashboard?.convictionLocks ?? [];
    return [...localLocks, ...baseLocks].map((lock) => ({
      ...lock,
      unlocked: lock.unlocked || Boolean(unlockedLocalIds[lock.lockId]),
      active: !lock.unlocked && !unlockedLocalIds[lock.lockId] && lock.unlockTime > nowSec,
    }));
  }, [userDashboard?.convictionLocks, localLocks, unlockedLocalIds, nowSec]);

  const activeBonusLocks = useMemo(() => {
    return (userDashboard?.bonuses ?? []).filter(
      (b) => (b.status === "locked" || b.status === "lock_claimed") && b.lockId
    );
  }, [userDashboard?.bonuses]);

  const totalLockedKyro = useMemo(() => {
    const conv = projectedConvictionLocks
      .filter((l) => !l.unlocked)
      .reduce((sum, l) => sum + l.amountKyro, 0);
    const bonus = activeBonusLocks
      .filter((b) => b.status === "locked" && !claimedBonusLocks[b.id])
      .reduce((sum, b) => sum + b.lockedBonusKyro, 0);
    return conv + bonus;
  }, [projectedConvictionLocks, activeBonusLocks, claimedBonusLocks]);

  const projectedLockBoostBps = useMemo(() => {
    const amt = Number(lockAmount);
    const added = Number.isFinite(amt) && amt > 0 ? amt : 0;
    const currentActive = projectedConvictionLocks
      .filter((l) => l.active)
      .reduce((sum, l) => sum + l.amountKyro, 0);
    return calculateConvictionMultiplierBps(
      BigInt(Math.round(currentActive + added)) * 10n ** 18n,
      CONVICTION_CAP_BPS,
      BigInt(CONVICTION_FULL_STAKE_KYRO) * 10n ** 18n
    );
  }, [lockAmount, projectedConvictionLocks]);

  const activityItems = useMemo(() => {
    return [...localActivity, ...(userDashboard?.activity ?? [])].slice(0, 30);
  }, [localActivity, userDashboard?.activity]);

  const swapNumeric = Number(swapAmount);
  const swapGrossUsdc =
    Number.isFinite(swapNumeric) && swapNumeric > 0
      ? swapAsset === "ETH"
        ? swapNumeric * ethPriceUsd
        : swapNumeric
      : 0;
  const swapSlippageFactor = 1 - Math.max(0, Math.min(5, Number(slippagePct) || 0.5)) / 100;
  const swapMinOutUsdc = swapGrossUsdc * swapSlippageFactor;

  const pushLocalActivity = useCallback(
    (item: Omit<ActivityItemDTO, "id" | "address" | "timestamp">) => {
      setLocalActivity((prev) => [
        {
          ...item,
          id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          address: address ?? "0x0000000000000000000000000000000000000000",
          timestamp: Math.floor(Date.now() / 1000),
        },
        ...prev,
      ]);
    },
    [address]
  );

  const handleCopyAddress = async () => {
    if (!address) return;
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      notify("Deposit address copied.", "success");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      notify("Copy failed. Select the address manually.", "error");
    }
  };

  const handleFaucet = async () => {
    if (!address) {
      openAuthModal();
      return;
    }
    setBusyAction("faucet");
    try {
      const res = await fetch("/api/faucet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address }),
      });
      const data = (await res.json()) as FaucetResponseDTO & { error?: string };
      if (!res.ok) {
        notify(data.error ?? "Faucet request failed.", "error");
        return;
      }
      setLastFaucetResult(data);
      if (data.mode === "demo") {
        updateDemoBalances({
          eth: data.credited.eth,
          usdc: data.credited.usdc,
          usdt: data.credited.usdt,
          kyro: data.credited.kyro,
        });
      } else {
        await refreshUser();
      }
      pushLocalActivity({
        type: "BonusClaimed",
        title: "Testnet faucet credited",
        description: `Added ${data.credited.eth} ETH, ${formatUsdc(data.credited.usdc)}, ${data.credited.usdt.toLocaleString()} USDT, and ${formatKyro(data.credited.kyro)}.`,
        poolAddress: null,
        ticker: null,
        amount: data.credited.usdc,
        symbol: "USDC",
        txHash: data.txHashes[0] ?? "0xpreview",
      });
      notify(data.message, "success");
    } catch {
      notify("Could not reach faucet endpoint.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleSwap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!address) {
      openAuthModal();
      return;
    }
    if (!Number.isFinite(swapNumeric) || swapNumeric <= 0) {
      notify("Enter a valid swap amount.", "error");
      return;
    }
    const available = swapAsset === "ETH" ? balances.eth : balances.usdt;
    if (swapNumeric > available) {
      notify(`Insufficient ${swapAsset} balance.`, "error");
      return;
    }

    setBusyAction("swap");
    try {
      if (isLiveTxReady && deployment && chain) {
        const walletClient = await getWalletClient();
        if (!walletClient?.account) throw new Error("Wallet signer unavailable.");
        const rpc = getRpcUrlForChain(chain.id);
        const publicClient = createPublicClient({ chain, transport: http(rpc) });
        const minOut = parseUnits(swapMinOutUsdc.toFixed(6), 6);

        let txHash: `0x${string}`;
        if (swapAsset === "ETH") {
          txHash = await walletClient.writeContract({
            address: deployment.swapRouter,
            abi: mockSwapRouterAbi,
            functionName: "swapExactETHForToken",
            args: [deployment.usdc, minOut, address],
            value: parseEther(swapNumeric.toString()),
            account: walletClient.account,
            chain,
          });
        } else {
          const amountIn = parseUnits(swapNumeric.toFixed(6), 6);
          const approveHash = await walletClient.writeContract({
            address: deployment.usdt,
            abi: mockERC20Abi,
            functionName: "approve",
            args: [deployment.swapRouter, amountIn],
            account: walletClient.account,
            chain,
          });
          await publicClient.waitForTransactionReceipt({ hash: approveHash });
          txHash = await walletClient.writeContract({
            address: deployment.swapRouter,
            abi: mockSwapRouterAbi,
            functionName: "swapExactInputSingle",
            args: [deployment.usdt, deployment.usdc, amountIn, minOut, address],
            account: walletClient.account,
            chain,
          });
        }
        await publicClient.waitForTransactionReceipt({ hash: txHash });
        await refreshUser();
        pushLocalActivity({
          type: "PayoutClaimed",
          title: `Swapped ${swapAsset} to USDC`,
          description: `${swapNumeric} ${swapAsset} swapped for approx ${formatUsdc(swapGrossUsdc)}.`,
          poolAddress: null,
          ticker: null,
          amount: swapGrossUsdc,
          symbol: "USDC",
          txHash,
        });
        notify(`Swap settled (${formatAddress(txHash)}).`, "success");
      } else {
        updateDemoBalances({
          eth: swapAsset === "ETH" ? -swapNumeric : 0,
          usdt: swapAsset === "USDT" ? -swapNumeric : 0,
          usdc: swapGrossUsdc,
        });
        pushLocalActivity({
          type: "PayoutClaimed",
          title: `Swapped ${swapAsset} to USDC (preview)`,
          description: `${swapNumeric} ${swapAsset} converted to ${formatUsdc(swapGrossUsdc)}.`,
          poolAddress: null,
          ticker: null,
          amount: swapGrossUsdc,
          symbol: "USDC",
          txHash: "0xpreview",
        });
        notify(`Preview swap: +${formatUsdc(swapGrossUsdc)} added.`, "success");
      }
      setActiveModal(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Swap failed.";
      notify(msg.slice(0, 140), "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!address) {
      openAuthModal();
      return;
    }
    if (!isAddress(withdrawTo)) {
      notify("Enter a valid destination 0x address.", "error");
      return;
    }
    const amt = Number(withdrawAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      notify("Enter a valid withdrawal amount.", "error");
      return;
    }
    const avail =
      withdrawAsset === "USDC"
        ? balances.usdc
        : withdrawAsset === "USDT"
          ? balances.usdt
          : withdrawAsset === "ETH"
            ? balances.eth
            : balances.kyro;
    if (amt > avail) {
      notify(`Insufficient ${withdrawAsset} balance.`, "error");
      return;
    }

    setBusyAction("withdraw");
    try {
      if (isLiveTxReady && deployment && chain) {
        const walletClient = await getWalletClient();
        if (!walletClient?.account) throw new Error("Wallet signer unavailable.");
        const rpc = getRpcUrlForChain(chain.id);
        const publicClient = createPublicClient({ chain, transport: http(rpc) });

        let txHash: `0x${string}`;
        if (withdrawAsset === "ETH") {
          txHash = await walletClient.sendTransaction({
            account: walletClient.account,
            to: withdrawTo as `0x${string}`,
            value: parseEther(amt.toString()),
            chain,
          });
        } else {
          const tokenAddr =
            withdrawAsset === "USDC"
              ? deployment.usdc
              : withdrawAsset === "USDT"
                ? deployment.usdt
                : deployment.kyroToken;
          const tokenAbi = withdrawAsset === "KYRO" ? kyroTokenAbi : mockERC20Abi;
          const decimals = withdrawAsset === "KYRO" ? 18 : 6;
          txHash = await walletClient.writeContract({
            address: tokenAddr,
            abi: tokenAbi,
            functionName: "transfer",
            args: [withdrawTo as `0x${string}`, parseUnits(amt.toFixed(decimals === 6 ? 6 : 4), decimals)],
            account: walletClient.account,
            chain,
          });
        }
        await publicClient.waitForTransactionReceipt({ hash: txHash });
        await refreshUser();
        pushLocalActivity({
          type: "PayoutClaimed",
          title: `Withdrew ${withdrawAsset}`,
          description: `Sent ${amt} ${withdrawAsset} to ${formatAddress(withdrawTo)}.`,
          poolAddress: null,
          ticker: null,
          amount: amt,
          symbol: withdrawAsset === "USDT" ? "USDC" : withdrawAsset,
          txHash,
        });
        notify(`Sent ${amt} ${withdrawAsset} to ${formatAddress(withdrawTo)}.`, "success");
      } else {
        updateDemoBalances({
          [withdrawAsset.toLowerCase()]: -amt,
        });
        pushLocalActivity({
          type: "PayoutClaimed",
          title: `Withdrew ${withdrawAsset} (preview)`,
          description: `Simulated transfer of ${amt} ${withdrawAsset} to ${formatAddress(withdrawTo)}.`,
          poolAddress: null,
          ticker: null,
          amount: amt,
          symbol: withdrawAsset === "USDT" ? "USDC" : withdrawAsset,
          txHash: "0xpreview",
        });
        notify(`Preview withdrawal recorded for ${amt} ${withdrawAsset}.`, "info");
      }
      setActiveModal(null);
      setWithdrawTo("");
    } catch (err) {
      notify(err instanceof Error ? err.message.slice(0, 140) : "Withdrawal failed.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleLockKyro = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!address) {
      openAuthModal();
      return;
    }
    const amt = Number(lockAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      notify("Enter a valid $KYRO amount to lock.", "error");
      return;
    }
    if (amt > balances.kyro) {
      notify("Insufficient KYRO balance.", "error");
      return;
    }
    if (lockDays < CONVICTION_MIN_DAYS) {
      notify(`Minimum lock duration is ${CONVICTION_MIN_DAYS} days.`, "error");
      return;
    }

    setBusyAction("lock");
    try {
      const durationSec = BigInt(lockDays * 86_400);
      if (isLiveTxReady && deployment && chain) {
        const walletClient = await getWalletClient();
        if (!walletClient?.account) throw new Error("Wallet signer unavailable.");
        const rpc = getRpcUrlForChain(chain.id);
        const publicClient = createPublicClient({ chain, transport: http(rpc) });
        const amountWei = parseUnits(amt.toString(), 18);

        const approveHash = await walletClient.writeContract({
          address: deployment.kyroToken,
          abi: kyroTokenAbi,
          functionName: "approve",
          args: [deployment.convictionLock, amountWei],
          account: walletClient.account,
          chain,
        });
        await publicClient.waitForTransactionReceipt({ hash: approveHash });

        const lockHash = await walletClient.writeContract({
          address: deployment.convictionLock,
          abi: convictionLockAbi,
          functionName: "lock",
          args: [amountWei, durationSec],
          account: walletClient.account,
          chain,
        });
        await publicClient.waitForTransactionReceipt({ hash: lockHash });
        await refreshUser();
        pushLocalActivity({
          type: "BonusLocked",
          title: "Conviction lock created",
          description: `Locked ${formatKyro(amt)} for ${lockDays} days.`,
          poolAddress: null,
          ticker: null,
          amount: amt,
          symbol: "KYRO",
          txHash: lockHash,
        });
        notify(`Locked ${formatKyro(amt)} for ${lockDays} days.`, "success");
      } else {
        const now = Math.floor(Date.now() / 1000);
        const newLock: ConvictionLockDTO = {
          lockId: String(Date.now()),
          user: address,
          amountKyro: amt,
          startTime: now,
          unlockTime: now + lockDays * 86_400,
          durationDays: lockDays,
          unlocked: false,
          active: true,
        };
        setLocalLocks((prev) => [newLock, ...prev]);
        updateDemoBalances({ kyro: -amt });
        pushLocalActivity({
          type: "BonusLocked",
          title: "Conviction lock created (preview)",
          description: `Locked ${formatKyro(amt)} for ${lockDays} days.`,
          poolAddress: null,
          ticker: null,
          amount: amt,
          symbol: "KYRO",
          txHash: "0xpreview",
        });
        notify(`Preview lock: ${formatKyro(amt)} locked for ${lockDays} days.`, "success");
      }
      setActiveModal(null);
    } catch (err) {
      notify(err instanceof Error ? err.message.slice(0, 140) : "Lock failed.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleUnlockConviction = async (lock: ConvictionLockDTO) => {
    setBusyAction(`unlock-${lock.lockId}`);
    try {
      if (isLiveTxReady && deployment && chain && /^\d+$/.test(lock.lockId)) {
        const walletClient = await getWalletClient();
        if (!walletClient?.account) throw new Error("Wallet signer unavailable.");
        const rpc = getRpcUrlForChain(chain.id);
        const publicClient = createPublicClient({ chain, transport: http(rpc) });

        const txHash = await walletClient.writeContract({
          address: deployment.convictionLock,
          abi: convictionLockAbi,
          functionName: "unlock",
          args: [BigInt(lock.lockId)],
          account: walletClient.account,
          chain,
        });
        await publicClient.waitForTransactionReceipt({ hash: txHash });
        await refreshUser();
        notify(`Unlocked ${formatKyro(lock.amountKyro)}.`, "success");
      } else {
        setUnlockedLocalIds((prev) => ({ ...prev, [lock.lockId]: true }));
        updateDemoBalances({ kyro: lock.amountKyro });
        pushLocalActivity({
          type: "BonusClaimed",
          title: "Conviction lock unlocked (preview)",
          description: `Returned ${formatKyro(lock.amountKyro)} to wallet.`,
          poolAddress: null,
          ticker: null,
          amount: lock.amountKyro,
          symbol: "KYRO",
          txHash: "0xpreview",
        });
        notify(`Unlocked ${formatKyro(lock.amountKyro)} (preview).`, "success");
      }
    } catch (err) {
      notify(err instanceof Error ? err.message.slice(0, 140) : "Unlock failed.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleClaimBonusLock = async (lockId: string, bonusId: string, amountKyro: number) => {
    setBusyAction(`bonus-${bonusId}`);
    try {
      if (isLiveTxReady && deployment && chain && /^\d+$/.test(lockId)) {
        const walletClient = await getWalletClient();
        if (!walletClient?.account) throw new Error("Wallet signer unavailable.");
        const rpc = getRpcUrlForChain(chain.id);
        const publicClient = createPublicClient({ chain, transport: http(rpc) });

        const txHash = await walletClient.writeContract({
          address: deployment.rewardsManager,
          abi: rewardsManagerAbi,
          functionName: "claimLockedBonus",
          args: [BigInt(lockId)],
          account: walletClient.account,
          chain,
        });
        await publicClient.waitForTransactionReceipt({ hash: txHash });
        await refreshUser();
        notify(`Claimed ${formatKyro(amountKyro)} 4-week bonus.`, "success");
      } else {
        setClaimedBonusLocks((prev) => ({ ...prev, [bonusId]: true }));
        updateDemoBalances({ kyro: amountKyro });
        notify(`Claimed ${formatKyro(amountKyro)} 4-week bonus (preview).`, "success");
      }
    } catch (err) {
      notify(err instanceof Error ? err.message.slice(0, 140) : "Claim failed.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const explorerUrl = address ? getExplorerAddressUrl(chainId, address) : null;

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#7A899E]">
            Account & Custody
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-[-0.02em] text-[#F3F6F9] sm:text-3xl">
            Wallet & Locked $KYRO
          </h1>
          <p className="mt-1.5 text-sm text-[#94A3B8]">
            Manage betting balances, swap into USDC, run faucet credits, and control conviction locks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => (isConnected ? setActiveModal("swap") : openAuthModal())}
            className="kyro-btn-secondary"
          >
            <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
            Swap
          </button>
          <button
            type="button"
            onClick={() => (isConnected ? setActiveModal("faucet") : openAuthModal())}
            className="kyro-btn-secondary"
          >
            <Droplets className="h-4 w-4 text-[#38BDF8]" aria-hidden="true" />
            Testnet Faucet
          </button>
          <button
            type="button"
            onClick={() => (isConnected ? setActiveModal("deposit") : openAuthModal())}
            className="kyro-btn-primary"
          >
            <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
            Deposit
          </button>
          <button
            type="button"
            onClick={() => (isConnected ? setActiveModal("withdraw") : openAuthModal())}
            className="kyro-btn-secondary"
          >
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            Withdraw
          </button>
        </div>
      </div>

      {!isConnected && (
        <div className="kyro-card-accent mt-6 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Wallet className="mt-0.5 h-5 w-5 shrink-0 text-[#00C805]" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold text-[#F3F6F9]">Connect a wallet to manage funds</h2>
              <p className="mt-0.5 text-sm text-[#94A3B8]">
                Sign in with an injected wallet, Google, or email to receive a live address and faucet funds.
              </p>
            </div>
          </div>
          <button type="button" onClick={openAuthModal} className="kyro-btn-primary shrink-0">
            Connect Wallet
          </button>
        </div>
      )}

      {/* Top Row: Deposit Address + Locked Summary */}
      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <div className="kyro-card flex flex-col justify-between p-5 lg:col-span-2">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.05em] text-[#7A899E]">
                Deposit Address
              </span>
              <span className="kyro-chip">
                {chain?.name ?? `Chain ${chainId}`}
              </span>
            </div>
            <span
              className="kyro-chip"
              style={{
                borderColor: isLiveTxReady ? "rgba(0,200,5,0.32)" : "rgba(56,189,248,0.32)",
                color: isLiveTxReady ? "#00C805" : "#38BDF8",
                backgroundColor: isLiveTxReady ? "rgba(0,200,5,0.12)" : "rgba(56,189,248,0.12)",
              }}
            >
              {isLiveTxReady ? "Live On-Chain" : "Preview Mode"}
            </span>
          </div>

          <div className="mt-4 flex flex-col gap-3 rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <code className="break-all font-mono text-sm font-medium text-[#F3F6F9] tabular-nums">
              {address ?? "Not connected"}
            </code>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                disabled={!address}
                onClick={handleCopyAddress}
                className="kyro-btn-secondary px-3 text-xs"
              >
                {copied ? <Check className="h-4 w-4 text-[#00C805]" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                {copied ? "Copied" : "Copy"}
              </button>
              {explorerUrl ? (
                <a
                  href={explorerUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="kyro-btn-secondary px-3 text-xs"
                >
                  Explorer
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  title="Local Anvil has no public explorer"
                  className="kyro-btn-secondary px-3 text-xs"
                >
                  Local RPC
                </button>
              )}
            </div>
          </div>

          <p className="mt-3 text-xs text-[#7A899E]">
            Send USDC, USDT, ETH, or KYRO on {chain?.name ?? "Robinhood Chain"}. ETH and USDT auto-swap to USDC inside pool bet slips.
          </p>
        </div>

        <div className="kyro-card-accent flex flex-col justify-between p-5">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-[0.05em] text-[#7A899E]">
                Locked $KYRO
              </span>
              <Lock className="h-4 w-4 text-[#00C805]" aria-hidden="true" />
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold text-[#F3F6F9] tabular-nums">
              {formatKyro(totalLockedKyro)}
            </p>
            <p className="mt-1 text-sm text-[#94A3B8]">
              Active boost:{" "}
              <span className="font-mono font-semibold text-[#00C805] tabular-nums">
                +{(convictionBps / 100).toFixed(2)}%
              </span>{" "}
              <span className="text-xs text-[#7A899E]">(max +15%)</span>
            </p>
          </div>
          <div className="mt-4 flex items-center gap-2">
            <button
              type="button"
              onClick={() => (isConnected ? setActiveModal("lock") : openAuthModal())}
              className="kyro-btn-primary w-full"
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              Lock More
            </button>
          </div>
        </div>
      </div>

      {/* Balances Table */}
      <section className="mt-8" aria-labelledby="balances-heading">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="balances-heading" className="text-lg font-semibold tracking-[-0.01em] text-[#F3F6F9]">
            Balances
          </h2>
          {tierProfile && (
            <Link href="/tiers" className="inline-flex items-center gap-2 text-xs font-medium text-[#94A3B8] hover:text-[#F3F6F9]">
              <TierBadgeIcon
                tier={tierProfile.effectiveTier}
                size={24}
                isTeamGranted={tierProfile.isGranted}
                showLabel
              />
            </Link>
          )}
        </div>

        <div className="table-wrapper" tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th scope="col">Asset</th>
                <th scope="col">Balance</th>
                <th scope="col">Role in kyro</th>
                <th scope="col">Bonus / Notes</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              <tr
                style={
                  {
                    "--label-2": '"Balance"',
                    "--label-3": '"Role in kyro"',
                    "--label-4": '"Bonus / Notes"',
                    "--label-5": '"Actions"',
                  } as React.CSSProperties
                }
              >
                <th scope="row">
                  <div className="flex flex-col">
                    <span className="text-sm font-semibold text-[#F3F6F9]">USDC</span>
                    <span className="text-xs font-normal text-[#7A899E]">USD Coin</span>
                  </div>
                </th>
                <td className="font-mono text-sm font-medium text-[#F3F6F9] tabular-nums">
                  {formatUsdc(balances.usdc, { symbol: false })} USDC
                </td>
                <td className="text-sm text-[#94A3B8]">Primary settlement & dispute bond</td>
                <td className="text-xs text-[#7A899E]">0% slippage in standard pools</td>
                <td>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => (isConnected ? setActiveModal("deposit") : openAuthModal())}
                      className="kyro-btn-secondary min-h-[36px] px-3 text-xs"
                    >
                      Deposit
                    </button>
                    <Link href="/pools" className="kyro-btn-secondary min-h-[36px] px-3 text-xs">
                      Bet
                    </Link>
                  </div>
                </td>
              </tr>

              <tr
                style={
                  {
                    "--label-2": '"Balance"',
                    "--label-3": '"Role in kyro"',
                    "--label-4": '"Bonus / Notes"',
                    "--label-5": '"Actions"',
                  } as React.CSSProperties
                }
              >
                <th scope="row">
                  <div className="flex flex-col">
                    <span className="text-sm font-semibold text-[#F3F6F9]">USDT</span>
                    <span className="text-xs font-normal text-[#7A899E]">Tether USD</span>
                  </div>
                </th>
                <td className="font-mono text-sm font-medium text-[#F3F6F9] tabular-nums">
                  {balances.usdt.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDT
                </td>
                <td className="text-sm text-[#94A3B8]">Auto-swaps 1:1 into USDC</td>
                <td className="text-xs text-[#7A899E]">EntryRouter supported</td>
                <td>
                  <button
                    type="button"
                    onClick={() => {
                      setSwapAsset("USDT");
                      if (isConnected) setActiveModal("swap");
                      else openAuthModal();
                    }}
                    className="kyro-btn-secondary min-h-[36px] px-3 text-xs"
                  >
                    Swap to USDC
                  </button>
                </td>
              </tr>

              <tr
                style={
                  {
                    "--label-2": '"Balance"',
                    "--label-3": '"Role in kyro"',
                    "--label-4": '"Bonus / Notes"',
                    "--label-5": '"Actions"',
                  } as React.CSSProperties
                }
              >
                <th scope="row">
                  <div className="flex flex-col">
                    <span className="text-sm font-semibold text-[#F3F6F9]">ETH</span>
                    <span className="text-xs font-normal text-[#7A899E]">Robinhood Chain Gas</span>
                  </div>
                </th>
                <td className="font-mono text-sm font-medium text-[#F3F6F9] tabular-nums">
                  {balances.eth.toLocaleString("en-US", { minimumFractionDigits: 4, maximumFractionDigits: 4 })} ETH
                </td>
                <td className="text-sm text-[#94A3B8]">Network gas & swap betting</td>
                <td className="font-mono text-xs text-[#7A899E] tabular-nums">
                  Ref: {formatUsdc(ethPriceUsd)} / ETH
                </td>
                <td>
                  <button
                    type="button"
                    onClick={() => {
                      setSwapAsset("ETH");
                      if (isConnected) setActiveModal("swap");
                      else openAuthModal();
                    }}
                    className="kyro-btn-secondary min-h-[36px] px-3 text-xs"
                  >
                    Swap to USDC
                  </button>
                </td>
              </tr>

              <tr
                style={
                  {
                    "--label-2": '"Balance"',
                    "--label-3": '"Role in kyro"',
                    "--label-4": '"Bonus / Notes"',
                    "--label-5": '"Actions"',
                  } as React.CSSProperties
                }
              >
                <th scope="row">
                  <div className="flex flex-col">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[#F3F6F9]">$KYRO</span>
                      <span className="rounded-full border border-[rgba(0,200,5,0.32)] bg-[rgba(0,200,5,0.12)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#00C805] tabular-nums">
                        {bonusBackPct}% bonus back
                      </span>
                    </div>
                    <span className="text-xs font-normal text-[#7A899E]">Protocol Bonus Token</span>
                  </div>
                </th>
                <td className="font-mono text-sm font-medium text-[#F3F6F9] tabular-nums">
                  {formatKyro(balances.kyro)}
                </td>
                <td className="text-sm text-[#94A3B8]">Bonds, boost locks, token pools, votes</td>
                <td className="text-xs text-[#00C805]">
                  <span className="font-mono tabular-nums">{tierProfile?.tierName ?? "Scout"}</span> tier · Lock 4w for 2x base
                </td>
                <td>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => (isConnected ? setActiveModal("lock") : openAuthModal())}
                      className="kyro-btn-primary min-h-[36px] px-3 text-xs"
                    >
                      Lock
                    </button>
                    <Link href="/rewards" className="kyro-btn-secondary min-h-[36px] px-3 text-xs">
                      Rewards
                    </Link>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Locked $KYRO Section */}
      <section className="mt-8" aria-labelledby="locked-heading">
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 id="locked-heading" className="text-lg font-semibold tracking-[-0.01em] text-[#F3F6F9]">
              Active Locks & Countdowns
            </h2>
            <p className="text-xs text-[#7A899E]">
              Conviction locks run 7+ days for up to +15% bonus multiplier at 10,000 KYRO. Unlocks always remain open even if betting pauses.
            </p>
          </div>
          <button
            type="button"
            onClick={() => (isConnected ? setActiveModal("lock") : openAuthModal())}
            className="kyro-btn-secondary shrink-0"
          >
            <Lock className="h-4 w-4 text-[#00C805]" aria-hidden="true" />
            New Conviction Lock
          </button>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {/* Conviction Locks */}
          <div className="kyro-card p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#F3F6F9]">Conviction Locks</h3>
              <span className="font-mono text-xs text-[#00C805] tabular-nums">
                +{(convictionBps / 100).toFixed(2)}% active
              </span>
            </div>

            {projectedConvictionLocks.length === 0 ? (
              <div className="mt-4 rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] p-4 text-sm text-[#94A3B8]">
                No conviction locks yet. Lock $KYRO for at least 7 days to boost winning bonus-back up to +15%.
              </div>
            ) : (
              <ul className="mt-4 space-y-3">
                {projectedConvictionLocks.map((lock) => {
                  const canUnlock = !lock.unlocked && nowSec >= lock.unlockTime;
                  const shareBoost = calculateConvictionMultiplierBps(
                    BigInt(Math.round(lock.amountKyro)) * 10n ** 18n,
                    CONVICTION_CAP_BPS,
                    BigInt(CONVICTION_FULL_STAKE_KYRO) * 10n ** 18n
                  );
                  return (
                    <li
                      key={lock.lockId}
                      className="flex flex-col gap-3 rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-semibold text-[#F3F6F9] tabular-nums">
                            {formatKyro(lock.amountKyro)}
                          </span>
                          <span className="rounded-full border border-[rgba(0,200,5,0.28)] bg-[rgba(0,200,5,0.12)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#00C805] tabular-nums">
                            +{(shareBoost / 100).toFixed(2)}%
                          </span>
                        </div>
                        <p className="mt-1 font-mono text-xs text-[#7A899E] tabular-nums">
                          {lock.unlocked
                            ? "Unlocked"
                            : canUnlock
                              ? "Ready to unlock"
                              : `${lock.durationDays}d term · unlocks in ${formatCountdown(lock.unlockTime, nowSec)}`}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={!canUnlock || busyAction === `unlock-${lock.lockId}`}
                        onClick={() => handleUnlockConviction(lock)}
                        className={canUnlock ? "kyro-btn-primary min-h-[38px] px-3 text-xs" : "kyro-btn-secondary min-h-[38px] px-3 text-xs"}
                      >
                        <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                        {lock.unlocked ? "Unlocked" : canUnlock ? "Unlock" : "Locked"}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* 4-Week Bonus Locks */}
          <div className="kyro-card p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#F3F6F9]">4-Week 2x Bonus Locks</h3>
              <Link href="/rewards" className="text-xs font-medium text-[#00C805] hover:underline">
                View rewards
              </Link>
            </div>

            {activeBonusLocks.length === 0 ? (
              <div className="mt-4 rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] p-4 text-sm text-[#94A3B8]">
                No 4-week bonus locks yet. Choose &ldquo;Lock 4 Weeks (2x Bonus)&rdquo; on Rewards to double your base tier bonus.
              </div>
            ) : (
              <ul className="mt-4 space-y-3">
                {activeBonusLocks.map((bonus) => {
                  const isClaimed =
                    bonus.status === "lock_claimed" || Boolean(claimedBonusLocks[bonus.id]);
                  const matured =
                    !isClaimed && bonus.unlockTime !== null && nowSec >= bonus.unlockTime;
                  return (
                    <li
                      key={bonus.id}
                      className="flex flex-col gap-3 rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-semibold text-[#F3F6F9] tabular-nums">
                            {formatKyro(bonus.lockedBonusKyro)}
                          </span>
                          <span className="kyro-chip font-mono text-[11px]">{bonus.ticker}</span>
                        </div>
                        <p className="mt-1 font-mono text-xs text-[#7A899E] tabular-nums">
                          {isClaimed
                            ? "Claimed"
                            : matured
                              ? "Matured · ready to claim"
                              : bonus.unlockTime
                                ? `Unlocks in ${formatCountdown(bonus.unlockTime, nowSec)}`
                                : "28-day lock"}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={!matured || busyAction === `bonus-${bonus.id}`}
                        onClick={() =>
                          handleClaimBonusLock(bonus.lockId ?? "", bonus.id, bonus.lockedBonusKyro)
                        }
                        className={matured ? "kyro-btn-primary min-h-[38px] px-3 text-xs" : "kyro-btn-secondary min-h-[38px] px-3 text-xs"}
                      >
                        {isClaimed ? "Claimed" : matured ? "Claim" : "Vesting"}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* Activity Table */}
      <section className="mt-8" aria-labelledby="activity-heading">
        <h2 id="activity-heading" className="mb-3 text-lg font-semibold tracking-[-0.01em] text-[#F3F6F9]">
          Wallet Activity
        </h2>

        {activityItems.length === 0 ? (
          <div className="kyro-card p-6 text-center">
            <p className="text-sm text-[#94A3B8]">No wallet activity recorded yet.</p>
            <div className="mt-3 flex justify-center gap-2">
              <button
                type="button"
                onClick={() => (isConnected ? setActiveModal("faucet") : openAuthModal())}
                className="kyro-btn-secondary"
              >
                Use Testnet Faucet
              </button>
              <Link href="/pools" className="kyro-btn-primary">
                Browse Open Pools
              </Link>
            </div>
          </div>
        ) : (
          <div className="table-wrapper" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th scope="col">Event</th>
                  <th scope="col">Details</th>
                  <th scope="col">Amount</th>
                  <th scope="col">Time</th>
                  <th scope="col">Tx</th>
                </tr>
              </thead>
              <tbody>
                {activityItems.map((item) => {
                  const txUrl =
                    item.txHash && item.txHash.startsWith("0x") && item.txHash.length === 66
                      ? getExplorerTxUrl(chainId, item.txHash)
                      : null;
                  return (
                    <tr
                      key={item.id}
                      style={
                        {
                          "--label-2": '"Details"',
                          "--label-3": '"Amount"',
                          "--label-4": '"Time"',
                          "--label-5": '"Tx"',
                        } as React.CSSProperties
                      }
                    >
                      <th scope="row">
                        <span className="text-sm font-semibold text-[#F3F6F9]">{item.title}</span>
                      </th>
                      <td className="max-w-[300px] truncate text-sm text-[#94A3B8]">
                        {item.description}
                      </td>
                      <td className="font-mono text-sm font-medium text-[#F3F6F9] tabular-nums">
                        {item.amount !== null
                          ? item.symbol === "USDC"
                            ? `${formatUsdc(item.amount, { symbol: false })} USDC`
                            : item.symbol === "KYRO"
                              ? formatKyro(item.amount)
                              : `${item.amount} ${item.symbol ?? ""}`
                          : "—"}
                      </td>
                      <td className="font-mono text-xs text-[#7A899E] tabular-nums">
                        {new Date(item.timestamp * 1000).toLocaleString("en-US", {
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td className="font-mono text-xs text-[#7A899E] tabular-nums">
                        {txUrl ? (
                          <a
                            href={txUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[#38BDF8] hover:underline"
                          >
                            {formatAddress(item.txHash)}
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        ) : (
                          formatAddress(item.txHash || "preview")
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Native Light-Dismiss Dialog */}
      <dialog
        ref={dialogRef}
        {...({ closedby: "any" } as Record<string, string>)}
        aria-labelledby="wallet-modal-title"
        onClose={() => setActiveModal(null)}
        onClick={(e) => attachLightDismissFallback(dialogRef.current, e)}
        className="w-full max-w-[480px]"
      >
        <div className="flex items-center justify-between border-b border-[rgba(255,255,255,0.08)] px-5 py-4">
          <h2 id="wallet-modal-title" className="text-base font-semibold text-[#F3F6F9]">
            {activeModal === "swap" && "Swap into USDC"}
            {activeModal === "faucet" && "Buy / Testnet Faucet"}
            {activeModal === "deposit" && "Deposit Funds"}
            {activeModal === "withdraw" && "Withdraw Funds"}
            {activeModal === "lock" && "Lock $KYRO for Conviction Boost"}
          </h2>
          <form method="dialog">
            <button
              type="submit"
              aria-label="Close modal"
              className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] text-[#94A3B8] hover:bg-[#1B222C] hover:text-[#F3F6F9]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </div>

        <div className="p-5">
          {activeModal === "swap" && (
            <form onSubmit={handleSwap} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.04em] text-[#7A899E]">
                  Pay asset
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(["ETH", "USDT"] as const).map((asset) => (
                    <button
                      key={asset}
                      type="button"
                      onClick={() => setSwapAsset(asset)}
                      className={
                        swapAsset === asset
                          ? "kyro-btn-primary w-full"
                          : "kyro-btn-secondary w-full"
                      }
                    >
                      {asset}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label htmlFor="swap-amt" className="text-xs font-semibold uppercase tracking-[0.04em] text-[#7A899E]">
                    Amount ({swapAsset})
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setSwapAmount(
                        swapAsset === "ETH"
                          ? String(Math.max(0, Number((balances.eth * 0.5).toFixed(4))))
                          : String(balances.usdt)
                      )
                    }
                    className="font-mono text-xs text-[#00C805] hover:underline tabular-nums"
                  >
                    Avail: {swapAsset === "ETH" ? balances.eth.toFixed(4) : balances.usdt.toFixed(2)} {swapAsset}
                  </button>
                </div>
                <input
                  id="swap-amt"
                  type="number"
                  min="0"
                  step="any"
                  value={swapAmount}
                  onChange={(e) => setSwapAmount(e.target.value)}
                  className="h-11 w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3 font-mono text-sm text-[#F3F6F9] tabular-nums focus:border-[#00C805] focus:outline-none"
                />
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.04em] text-[#7A899E]">
                  Slippage tolerance
                </span>
                <div className="flex gap-2">
                  {["0.5", "1.0", "2.0"].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setSlippagePct(val)}
                      className={
                        slippagePct === val
                          ? "kyro-btn-primary min-h-[38px] flex-1 font-mono text-xs"
                          : "kyro-btn-secondary min-h-[38px] flex-1 font-mono text-xs"
                      }
                    >
                      {val}%
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] p-3.5 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-[#94A3B8]">Estimated output</span>
                  <span className="font-mono font-semibold text-[#F3F6F9] tabular-nums">
                    {formatUsdc(swapGrossUsdc, { symbol: false })} USDC
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#7A899E]">Minimum received</span>
                  <span className="font-mono text-[#94A3B8] tabular-nums">
                    {formatUsdc(swapMinOutUsdc, { symbol: false })} USDC
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#7A899E]">Rate</span>
                  <span className="font-mono text-[#94A3B8] tabular-nums">
                    {swapAsset === "ETH" ? `1 ETH = ${formatUsdc(ethPriceUsd)}` : "1 USDT = $1.00"}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={busyAction === "swap"}
                className="kyro-btn-primary w-full"
              >
                {busyAction === "swap" ? "Swapping..." : `Swap ${swapAsset} for USDC`}
              </button>
            </form>
          )}

          {activeModal === "faucet" && (
            <div className="space-y-4">
              <p className="text-sm text-[#94A3B8]">
                Request testnet balances to try earnings markets, conviction locks, and disputes. On local Anvil (chain 31337), live tokens are minted directly; in preview mode, demo credits are applied.
              </p>
              <div className="grid grid-cols-2 gap-2.5 rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] p-3.5 font-mono text-sm tabular-nums">
                <div>
                  <span className="block text-xs text-[#7A899E]">ETH</span>
                  <span className="font-semibold text-[#F3F6F9]">+1.00 ETH</span>
                </div>
                <div>
                  <span className="block text-xs text-[#7A899E]">USDC</span>
                  <span className="font-semibold text-[#F3F6F9]">+5,000.00 USDC</span>
                </div>
                <div>
                  <span className="block text-xs text-[#7A899E]">USDT</span>
                  <span className="font-semibold text-[#F3F6F9]">+2,500.00 USDT</span>
                </div>
                <div>
                  <span className="block text-xs text-[#7A899E]">$KYRO</span>
                  <span className="font-semibold text-[#00C805]">+25,000 KYRO</span>
                </div>
              </div>
              {lastFaucetResult && (
                <div className="rounded-[10px] border border-[rgba(0,200,5,0.32)] bg-[rgba(0,200,5,0.12)] p-3 text-xs text-[#F3F6F9]">
                  <p className="font-semibold text-[#00C805]">
                    {lastFaucetResult.mode === "live" ? "On-chain mint complete" : "Demo credits applied"}
                  </p>
                  <p className="mt-1 text-[#94A3B8]">{lastFaucetResult.message}</p>
                </div>
              )}
              <button
                type="button"
                disabled={busyAction === "faucet"}
                onClick={handleFaucet}
                className="kyro-btn-primary w-full"
              >
                <Droplets className="h-4 w-4" aria-hidden="true" />
                {busyAction === "faucet" ? "Crediting..." : "Claim Faucet Credits"}
              </button>
            </div>
          )}

          {activeModal === "deposit" && (
            <div className="space-y-4">
              <p className="text-sm text-[#94A3B8]">
                Transfer USDC, USDT, ETH, or KYRO to your address on{" "}
                <strong className="font-semibold text-[#F3F6F9]">
                  {chain?.name ?? `Chain ${chainId}`}
                </strong>
                .
              </p>
              <div className="rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] p-3.5">
                <span className="block text-xs font-semibold uppercase tracking-[0.04em] text-[#7A899E]">
                  Your Address
                </span>
                <code className="mt-1.5 block break-all font-mono text-sm text-[#F3F6F9] tabular-nums">
                  {address}
                </code>
                <button
                  type="button"
                  onClick={handleCopyAddress}
                  className="kyro-btn-secondary mt-3 w-full"
                >
                  {copied ? <Check className="h-4 w-4 text-[#00C805]" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                  {copied ? "Copied to clipboard" : "Copy address"}
                </button>
              </div>
              {deployment && (
                <div className="space-y-1.5 rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] p-3.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[#7A899E]">USDC</span>
                    <code className="font-mono text-[#94A3B8] tabular-nums">{formatAddress(deployment.usdc, 6)}</code>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#7A899E]">USDT</span>
                    <code className="font-mono text-[#94A3B8] tabular-nums">{formatAddress(deployment.usdt, 6)}</code>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#7A899E]">$KYRO</span>
                    <code className="font-mono text-[#94A3B8] tabular-nums">{formatAddress(deployment.kyroToken, 6)}</code>
                  </div>
                </div>
              )}
              <div className="flex items-start gap-2 rounded-[10px] border border-[rgba(56,189,248,0.28)] bg-[rgba(56,189,248,0.1)] p-3 text-xs text-[#94A3B8]">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#38BDF8]" aria-hidden="true" />
                <span>Only send assets on Robinhood Chain (or Local Anvil 31337 during development).</span>
              </div>
            </div>
          )}

          {activeModal === "withdraw" && (
            <form onSubmit={handleWithdraw} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.04em] text-[#7A899E]">
                  Asset
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {(["USDC", "USDT", "ETH", "KYRO"] as const).map((asset) => (
                    <button
                      key={asset}
                      type="button"
                      onClick={() => setWithdrawAsset(asset)}
                      className={
                        withdrawAsset === asset
                          ? "kyro-btn-primary min-h-[38px] px-2 text-xs"
                          : "kyro-btn-secondary min-h-[38px] px-2 text-xs"
                      }
                    >
                      {asset}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label htmlFor="withdraw-to" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.04em] text-[#7A899E]">
                  Recipient Address
                </label>
                <input
                  id="withdraw-to"
                  type="text"
                  placeholder="0x..."
                  value={withdrawTo}
                  onChange={(e) => setWithdrawTo(e.target.value)}
                  className="h-11 w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3 font-mono text-sm text-[#F3F6F9] focus:border-[#00C805] focus:outline-none"
                />
              </div>
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label htmlFor="withdraw-amt" className="text-xs font-semibold uppercase tracking-[0.04em] text-[#7A899E]">
                    Amount ({withdrawAsset})
                  </label>
                  <span className="font-mono text-xs text-[#7A899E] tabular-nums">
                    Avail:{" "}
                    {withdrawAsset === "USDC"
                      ? balances.usdc.toFixed(2)
                      : withdrawAsset === "USDT"
                        ? balances.usdt.toFixed(2)
                        : withdrawAsset === "ETH"
                          ? balances.eth.toFixed(4)
                          : balances.kyro.toFixed(2)}
                  </span>
                </div>
                <input
                  id="withdraw-amt"
                  type="number"
                  min="0"
                  step="any"
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  className="h-11 w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3 font-mono text-sm text-[#F3F6F9] tabular-nums focus:border-[#00C805] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={busyAction === "withdraw"}
                className="kyro-btn-primary w-full"
              >
                {busyAction === "withdraw" ? "Sending..." : `Withdraw ${withdrawAsset}`}
              </button>
            </form>
          )}

          {activeModal === "lock" && (
            <form onSubmit={handleLockKyro} className="space-y-4">
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label htmlFor="lock-amt" className="text-xs font-semibold uppercase tracking-[0.04em] text-[#7A899E]">
                    Amount ($KYRO)
                  </label>
                  <button
                    type="button"
                    onClick={() => setLockAmount(String(Math.floor(balances.kyro)))}
                    className="font-mono text-xs text-[#00C805] hover:underline tabular-nums"
                  >
                    Avail: {formatKyro(balances.kyro)}
                  </button>
                </div>
                <input
                  id="lock-amt"
                  type="number"
                  min="1"
                  step="any"
                  value={lockAmount}
                  onChange={(e) => setLockAmount(e.target.value)}
                  className="h-11 w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3 font-mono text-sm text-[#F3F6F9] tabular-nums focus:border-[#00C805] focus:outline-none"
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label htmlFor="lock-days" className="text-xs font-semibold uppercase tracking-[0.04em] text-[#7A899E]">
                    Duration (min 7 days)
                  </label>
                  <span className="font-mono text-xs font-semibold text-[#F3F6F9] tabular-nums">
                    {lockDays} days
                  </span>
                </div>
                <input
                  id="lock-days"
                  type="range"
                  min={CONVICTION_MIN_DAYS}
                  max={90}
                  step={1}
                  value={lockDays}
                  onChange={(e) => setLockDays(Number(e.target.value))}
                  className="w-full accent-[#00C805]"
                />
                <div className="mt-2 grid grid-cols-4 gap-2">
                  {DURATION_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setLockDays(preset)}
                      className={
                        lockDays === preset
                          ? "kyro-btn-primary min-h-[36px] px-2 font-mono text-xs"
                          : "kyro-btn-secondary min-h-[36px] px-2 font-mono text-xs"
                      }
                    >
                      {preset}d
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 rounded-[10px] border border-[rgba(0,200,5,0.28)] bg-[rgba(0,200,5,0.08)] p-3.5 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-[#94A3B8]">Current multiplier</span>
                  <span className="font-mono font-medium text-[#F3F6F9] tabular-nums">
                    +{(convictionBps / 100).toFixed(2)}%
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#94A3B8]">Projected multiplier</span>
                  <span className="font-mono font-semibold text-[#00C805] tabular-nums">
                    +{(projectedLockBoostBps / 100).toFixed(2)}%
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#7A899E]">Full +15% stake threshold</span>
                  <span className="font-mono text-[#94A3B8] tabular-nums">
                    {formatKyro(CONVICTION_FULL_STAKE_KYRO)}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={busyAction === "lock"}
                className="kyro-btn-primary w-full"
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
                {busyAction === "lock" ? "Locking..." : `Lock ${lockAmount || "0"} KYRO for ${lockDays}d`}
              </button>
            </form>
          )}
        </div>
      </dialog>
    </div>
  );
}
