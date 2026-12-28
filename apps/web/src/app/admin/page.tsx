"use client";

import { getRpcUrlForChain } from "@/lib/web3/wagmi-config";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Award,
  Coins,
  Gavel,
  PauseCircle,
  PlayCircle,
  PlusCircle,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import { createPublicClient, http, isAddress, keccak256, parseUnits, toHex } from "viem";
import {
  SECTORS,
  TIERS,
  earningsPoolAbi,
  formatAddress,
  formatKyro,
  formatUsdc,
  getChainById,
  getDeploymentByChainId,
  poolFactoryAbi,
  resolutionModuleAbi,
  tierRegistryAbi,
  tokenPoolAbi,
  treasuryAbi,
  type LeaderboardRowDTO,
  type PoolDTO,
  type TierId,
} from "@kyro/shared";
import { useKyroAuth } from "@/lib/web3/auth-context";
import { TierBadgeIcon } from "@/components/brand/TierBadgeIcon";

type AdminTab = "pools" | "resolver" | "grants" | "pauser";

interface ActiveGrantItem {
  address: string;
  tier: TierId;
  reason: string;
  expiresAt: number;
}

type ResolverModalState = {
  kind: "propose" | "dispute" | "cancel";
  pool: PoolDTO;
  isBeat?: boolean;
  slash?: boolean;
} | null;

const ROLE_PAUSER = keccak256(toHex("PAUSER_ROLE"));
const ROLE_RESOLVER = keccak256(toHex("RESOLVER_ROLE"));
const ROLE_TIER_GRANTER = keccak256(toHex("TIER_GRANTER_ROLE"));
const ROLE_DEFAULT_ADMIN =
  "0x0000000000000000000000000000000000000000000000000000000000000000" as const;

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

export default function AdminPage() {
  const {
    address,
    isConnected,
    chainId,
    mode,
    isAdmin,
    switchDemoAccount,
    openAuthModal,
    refreshUser,
    getWalletClient,
    notify,
    contractsReady,
  } = useKyroAuth();

  const [activeTab, setActiveTab] = useState<AdminTab>("pools");
  const [pools, setPools] = useState<PoolDTO[]>([]);
  const [grants, setGrants] = useState<ActiveGrantItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [bettingPaused, setBettingPaused] = useState(false);

  const [roles, setRoles] = useState({
    admin: false,
    resolver: false,
    granter: false,
    pauser: false,
  });

  // Pool Ops form
  const [opTicker, setOpTicker] = useState("NVDA");
  const [opCompany, setOpCompany] = useState("NVIDIA Corp.");
  const [opSector, setOpSector] = useState<string>(SECTORS[0]);
  const [opDate, setOpDate] = useState(() =>
    new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10)
  );
  const [opEps, setOpEps] = useState("$0.89");
  const [opType, setOpType] = useState<"standard" | "token">("standard");
  const [seedPoolAddr, setSeedPoolAddr] = useState("");
  const [seedBeatAmt, setSeedBeatAmt] = useState("500");
  const [seedMissAmt, setSeedMissAmt] = useState("500");
  const [boostAmt, setBoostAmt] = useState("2500");

  // Tier Granter form
  const [grantWallet, setGrantWallet] = useState("");
  const [grantTier, setGrantTier] = useState<TierId>(3);
  const [grantReason, setGrantReason] = useState("Partner / Beta tester cohort");
  const [grantExpiryDate, setGrantExpiryDate] = useState("");

  // Resolver modal
  const [resolverModal, setResolverModal] = useState<ResolverModalState>(null);
  const [evidenceUri, setEvidenceUri] = useState("https://www.sec.gov/edgar/searchedgar/companysearch");
  const [cancelReason, setCancelReason] = useState("Earnings report postponed or invalid consensus source");
  const [resolveBeat, setResolveBeat] = useState(true);
  const [upholdChallenger, setUpholdChallenger] = useState(true);
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  const deployment = useMemo(() => getDeploymentByChainId(chainId), [chainId]);
  const chain = useMemo(() => getChainById(chainId), [chainId]);
  const isLiveTxReady = Boolean(contractsReady && mode === "live" && isConnected && deployment);

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    try {
      const [poolsRes, boardRes] = await Promise.all([
        fetch("/api/pools"),
        fetch("/api/leaderboard?limit=50"),
      ]);
      const poolsData = (await poolsRes.json()) as { pools?: PoolDTO[] };
      const boardData = (await boardRes.json()) as { rows?: LeaderboardRowDTO[] };

      const list = poolsData.pools ?? [];
      setPools(list);
      if (list.length > 0) {
        setSeedPoolAddr((curr) => curr || list[0].address);
      }

      const grantedRows = (boardData.rows ?? [])
        .filter((r) => r.isGranted)
        .map((r) => ({
          address: r.address,
          tier: r.effectiveTier,
          reason: "Team-granted cohort access",
          expiresAt: 0,
        }));
      setGrants(grantedRows);
    } catch {
      setPools([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  // Read live RBAC roles + bettingPaused state
  useEffect(() => {
    if (!isLiveTxReady || !deployment || !chain || !address) {
      setRoles({
        admin: isAdmin,
        resolver: isAdmin,
        granter: isAdmin,
        pauser: isAdmin,
      });
      return;
    }
    let cancelled = false;
    const rpc = getRpcUrlForChain(chain.id);
    const client = createPublicClient({ chain, transport: http(rpc) });

    Promise.all([
      client.readContract({
        address: deployment.poolFactory,
        abi: poolFactoryAbi,
        functionName: "hasRole",
        args: [ROLE_DEFAULT_ADMIN, address],
      }),
      client.readContract({
        address: deployment.resolutionModule,
        abi: resolutionModuleAbi,
        functionName: "hasRole",
        args: [ROLE_RESOLVER, address],
      }),
      client.readContract({
        address: deployment.tierRegistry,
        abi: tierRegistryAbi,
        functionName: "hasRole",
        args: [ROLE_TIER_GRANTER, address],
      }),
      client.readContract({
        address: deployment.poolFactory,
        abi: poolFactoryAbi,
        functionName: "hasRole",
        args: [ROLE_PAUSER, address],
      }),
      client.readContract({
        address: deployment.poolFactory,
        abi: poolFactoryAbi,
        functionName: "bettingPaused",
      }),
    ])
      .then(([adm, resv, grnt, psr, paused]) => {
        if (cancelled) return;
        setRoles({
          admin: adm,
          resolver: resv,
          granter: grnt,
          pauser: psr,
        });
        setBettingPaused(paused);
      })
      .catch(() => {
        if (!cancelled) {
          setRoles({ admin: isAdmin, resolver: isAdmin, granter: isAdmin, pauser: isAdmin });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isLiveTxReady, deployment, chain, address, isAdmin]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (resolverModal && !dialog.open) dialog.showModal();
    else if (!resolverModal && dialog.open) dialog.close();
  }, [resolverModal]);

  const hasAnyRole =
    isAdmin || roles.admin || roles.resolver || roles.granter || roles.pauser;

  const selectedSeedPool = useMemo(
    () => pools.find((p) => p.address === seedPoolAddr) ?? null,
    [pools, seedPoolAddr]
  );

  const runLiveTx = async (
    contractAddress: `0x${string}`,
    abi: readonly unknown[],
    functionName: string,
    args: readonly unknown[]
  ) => {
    if (!chain) throw new Error("Chain config unavailable.");
    const walletClient = await getWalletClient();
    if (!walletClient?.account) throw new Error("Wallet signer unavailable.");
    const rpc = getRpcUrlForChain(chain.id);
    const publicClient = createPublicClient({ chain, transport: http(rpc) });

    const hash = await walletClient.writeContract({
      address: contractAddress,
      abi,
      functionName,
      args,
      account: walletClient.account,
      chain,
    });
    await publicClient.waitForTransactionReceipt({ hash });
    return hash as `0x${string}`;
  };

  const handleCreateTeamPool = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction("create-pool");
    try {
      const reportTime = Math.floor(new Date(`${opDate}T21:00:00Z`).getTime() / 1000);
      const reqStruct = {
        ticker: opTicker.trim().toUpperCase(),
        company: opCompany.trim(),
        sector: opSector,
        reportTime: BigInt(reportTime),
        publicOpenTime: BigInt(Math.floor(Date.now() / 1000)),
        dataSource: "SEC EDGAR / Team Verified",
        consensusEps: opEps.trim(),
      };
      if (isLiveTxReady && deployment) {
        await runLiveTx(
          deployment.poolFactory,
          poolFactoryAbi,
          opType === "token" ? "createTokenPool" : "createEarningsPool",
          [reqStruct]
        );
        await fetch("/api/sync", { method: "POST" }).catch(() => {});
        await loadAdminData();
        notify(`Team pool ${reqStruct.ticker} deployed (0 bond).`, "success");
      } else {
        notify(`Preview: Team pool ${reqStruct.ticker} queued (0 bond).`, "success");
      }
    } catch (err) {
      notify(err instanceof Error ? err.message.slice(0, 140) : "Create failed.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleSeedLiquidity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSeedPool) return;
    setBusyAction("seed");
    try {
      if (isLiveTxReady && deployment) {
        if (selectedSeedPool.poolType === "token") {
          await runLiveTx(deployment.treasury, treasuryAbi, "fundTokenPoolBoost", [
            selectedSeedPool.address as `0x${string}`,
            parseUnits(boostAmt || "0", 18),
          ]);
        } else {
          await runLiveTx(deployment.treasury, treasuryAbi, "seedEarningsPool", [
            selectedSeedPool.address as `0x${string}`,
            parseUnits(seedBeatAmt || "0", 6),
            parseUnits(seedMissAmt || "0", 6),
          ]);
        }
        await loadAdminData();
      }
      const addBeat = Number(seedBeatAmt) || 0;
      const addMiss = Number(seedMissAmt) || 0;
      const addBoost = Number(boostAmt) || 0;
      setPools((prev) =>
        prev.map((p) => {
          if (p.address !== selectedSeedPool.address) return p;
          if (p.poolType === "token") {
            return { ...p, boostedPrizePool: p.boostedPrizePool + addBoost };
          }
          return {
            ...p,
            beatTotal: p.beatTotal + addBeat,
            missTotal: p.missTotal + addMiss,
            totalPool: p.totalPool + addBeat + addMiss,
          };
        })
      );
      notify(
        selectedSeedPool.poolType === "token"
          ? `Boosted ${selectedSeedPool.ticker} by ${formatKyro(addBoost)}.`
          : `Seeded ${selectedSeedPool.ticker} (${formatUsdc(addBeat)} BEAT / ${formatUsdc(addMiss)} MISS).`,
        "success"
      );
    } catch (err) {
      notify(err instanceof Error ? err.message.slice(0, 140) : "Seeding failed.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmResolverAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolverModal) return;
    const { kind, pool, isBeat, slash } = resolverModal;
    setBusyAction(`resolver-${pool.address}`);
    try {
      if (kind === "propose") {
        if (isLiveTxReady && deployment) {
          await runLiveTx(deployment.resolutionModule, resolutionModuleAbi, "proposeOutcome", [
            pool.address as `0x${string}`,
            Boolean(isBeat),
            evidenceUri.trim(),
          ]);
        }
        setPools((prev) =>
          prev.map((p) =>
            p.address === pool.address
              ? {
                  ...p,
                  state: "Resolving",
                  proposedOutcome: isBeat ? "Beat" : "Miss",
                  evidenceUri: evidenceUri.trim(),
                  disputeDeadline: Math.floor(Date.now() / 1000) + 86_400,
                }
              : p
          )
        );
        notify(`Proposed ${isBeat ? "BEAT" : "MISS"} for ${pool.ticker}.`, "success");
      } else if (kind === "dispute") {
        if (isLiveTxReady && deployment) {
          await runLiveTx(deployment.resolutionModule, resolutionModuleAbi, "resolveDispute", [
            pool.address as `0x${string}`,
            resolveBeat,
            upholdChallenger,
          ]);
        }
        setPools((prev) =>
          prev.map((p) =>
            p.address === pool.address
              ? {
                  ...p,
                  state: "Settled",
                  disputed: false,
                  finalOutcome: resolveBeat ? "Beat" : "Miss",
                }
              : p
          )
        );
        notify(
          `Dispute resolved (${resolveBeat ? "BEAT" : "MISS"}, challenger ${upholdChallenger ? "upheld" : "rejected"}).`,
          "success"
        );
      } else if (kind === "cancel") {
        if (isLiveTxReady && deployment) {
          await runLiveTx(
            deployment.resolutionModule,
            resolutionModuleAbi,
            slash ? "cancelAndSlashBond" : "cancelPool",
            [pool.address as `0x${string}`, cancelReason.trim()]
          );
        }
        setPools((prev) =>
          prev.map((p) => (p.address === pool.address ? { ...p, state: "Cancelled" } : p))
        );
        notify(
          slash
            ? `Cancelled ${pool.ticker} and slashed creator bond.`
            : `Cancelled ${pool.ticker} with full refunds enabled.`,
          "success"
        );
      }
      setResolverModal(null);
    } catch (err) {
      notify(err instanceof Error ? err.message.slice(0, 140) : "Resolver action failed.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleFinalizeOutcome = async (pool: PoolDTO) => {
    setBusyAction(`finalize-${pool.address}`);
    try {
      if (isLiveTxReady && deployment) {
        await runLiveTx(deployment.resolutionModule, resolutionModuleAbi, "finalizeOutcome", [
          pool.address as `0x${string}`,
        ]);
      }
      setPools((prev) =>
        prev.map((p) =>
          p.address === pool.address
            ? { ...p, state: "Settled", finalOutcome: p.proposedOutcome }
            : p
        )
      );
      notify(`Finalized ${pool.ticker} as ${pool.proposedOutcome.toUpperCase()}.`, "success");
    } catch (err) {
      notify(err instanceof Error ? err.message.slice(0, 140) : "Finalize failed.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleGrantTier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAddress(grantWallet)) {
      notify("Enter a valid recipient wallet address.", "error");
      return;
    }
    setBusyAction("grant-tier");
    try {
      const expiresAt = grantExpiryDate
        ? Math.floor(new Date(`${grantExpiryDate}T23:59:59Z`).getTime() / 1000)
        : 0;
      if (isLiveTxReady && deployment) {
        await runLiveTx(deployment.tierRegistry, tierRegistryAbi, "grantTier", [
          grantWallet as `0x${string}`,
          grantTier,
          grantReason.trim(),
          BigInt(expiresAt),
        ]);
        await refreshUser();
      }
      setGrants((prev) => [
        {
          address: grantWallet.toLowerCase(),
          tier: grantTier,
          reason: grantReason.trim(),
          expiresAt,
        },
        ...prev.filter((g) => g.address.toLowerCase() !== grantWallet.toLowerCase()),
      ]);
      setGrantWallet("");
      notify(`Granted Tier ${grantTier} (${TIERS[grantTier - 1].name}) with Team mark.`, "success");
    } catch (err) {
      notify(err instanceof Error ? err.message.slice(0, 140) : "Grant failed.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleEndGrant = async (target: string) => {
    setBusyAction(`end-grant-${target}`);
    try {
      if (isLiveTxReady && deployment) {
        await runLiveTx(deployment.tierRegistry, tierRegistryAbi, "endTierGrant", [
          target as `0x${string}`,
        ]);
        await refreshUser();
      }
      setGrants((prev) => prev.filter((g) => g.address !== target));
      notify(`Ended Team tier grant for ${formatAddress(target)}.`, "success");
    } catch (err) {
      notify(err instanceof Error ? err.message.slice(0, 140) : "End grant failed.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleTogglePause = async () => {
    const nextPaused = !bettingPaused;
    setBusyAction("toggle-pause");
    try {
      if (isLiveTxReady && deployment) {
        await runLiveTx(deployment.poolFactory, poolFactoryAbi, "setBettingPaused", [nextPaused]);
      }
      setBettingPaused(nextPaused);
      notify(
        nextPaused
          ? "Betting PAUSED. Claims, refunds, and token unlocks remain active."
          : "Betting RESUMED across all open pools.",
        nextPaused ? "info" : "success"
      );
    } catch (err) {
      notify(err instanceof Error ? err.message.slice(0, 140) : "Pause toggle failed.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const order: AdminTab[] = ["pools", "resolver", "grants", "pauser"];
    const idx = order.indexOf(activeTab);
    if (e.key === "ArrowRight") {
      e.preventDefault();
      setActiveTab(order[(idx + 1) % order.length]);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      setActiveTab(order[(idx - 1 + order.length) % order.length]);
    }
  };

  if (!hasAnyRole) {
    return (
      <div className="mx-auto max-w-[760px] px-4 py-16 sm:px-6">
        <div className="kyro-card p-8 text-center">
          <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full border border-[rgba(245,158,11,0.32)] bg-[rgba(245,158,11,0.12)] text-[#F59E0B]">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-[#F3F6F9]">Team Console Restricted</h1>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#94A3B8]">
            Connected wallet ({address ? formatAddress(address) : "none"}) does not hold Admin, Resolver, Tier Granter, or Pauser roles.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {!isConnected && (
              <button type="button" onClick={openAuthModal} className="kyro-btn-primary">
                Connect Team Wallet
              </button>
            )}
            <button
              type="button"
              onClick={async () => {
                if (typeof switchDemoAccount === "function") {
                  await switchDemoAccount("admin");
                  notify("Switched to Demo Team Admin wallet.", "success");
                } else {
                  openAuthModal();
                }
              }}
              className="kyro-btn-secondary"
            >
              Switch to Demo Team Admin
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#7A899E]">
            Protocol Operations
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-[-0.02em] text-[#F3F6F9] sm:text-3xl">
            Team Console
          </h1>
          <p className="mt-1.5 text-sm text-[#94A3B8]">
            Manage team pools, outcome resolutions, disputes, tier grants, and emergency pause controls.
          </p>
        </div>

        {/* Role Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {[
            { label: "Admin", active: roles.admin || isAdmin },
            { label: "Resolver", active: roles.resolver || isAdmin },
            { label: "Tier Granter", active: roles.granter || isAdmin },
            { label: "Pauser", active: roles.pauser || isAdmin },
          ].map((role) => (
            <span
              key={role.label}
              className="rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.04em]"
              style={{
                borderColor: role.active ? "rgba(0,200,5,0.32)" : "rgba(255,255,255,0.1)",
                backgroundColor: role.active ? "rgba(0,200,5,0.12)" : "#151B22",
                color: role.active ? "#00C805" : "#7A899E",
              }}
            >
              {role.label}
            </span>
          ))}
        </div>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Team console sections"
        onKeyDown={handleTabKeyDown}
        className="mt-6 flex overflow-x-auto border-b border-[rgba(255,255,255,0.08)]"
      >
        {[
          { id: "pools", label: "Pool Operations", icon: PlusCircle },
          { id: "resolver", label: "Resolver Console", icon: Gavel },
          { id: "grants", label: "Tier Granter", icon: Award },
          { id: "pauser", label: "Pauser Safety", icon: PauseCircle },
        ].map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              id={`admin-tab-${id}`}
              aria-selected={active}
              tabIndex={active ? 0 : -1}
              onClick={() => setActiveTab(id as AdminTab)}
              className={`relative inline-flex min-h-[44px] shrink-0 items-center gap-2 px-4 text-sm font-semibold transition-colors ${
                active ? "text-[#F3F6F9]" : "text-[#94A3B8] hover:text-[#F3F6F9]"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {label}
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-[3px] rounded-t-full bg-[#00C805]"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Pool Operations */}
      <div
        role="tabpanel"
        aria-labelledby="admin-tab-pools"
        hidden={activeTab !== "pools"}
        className="mt-6 grid gap-6 lg:grid-cols-2"
      >
        <form onSubmit={handleCreateTeamPool} className="kyro-card space-y-4 p-5">
          <div>
            <h2 className="text-base font-semibold text-[#F3F6F9]">Create Team Pool (No Bond)</h2>
            <p className="mt-0.5 text-xs text-[#7A899E]">
              `ADMIN_ROLE` bypasses the 5,000 KYRO creation bond.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="op-ticker" className="mb-1 block text-xs font-semibold text-[#7A899E]">
                Ticker
              </label>
              <input
                id="op-ticker"
                value={opTicker}
                onChange={(e) => setOpTicker(e.target.value.toUpperCase())}
                className="h-11 w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3 font-mono text-sm text-[#F3F6F9]"
              />
            </div>
            <div>
              <label htmlFor="op-eps" className="mb-1 block text-xs font-semibold text-[#7A899E]">
                Consensus EPS
              </label>
              <input
                id="op-eps"
                value={opEps}
                onChange={(e) => setOpEps(e.target.value)}
                className="h-11 w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3 font-mono text-sm text-[#F3F6F9] tabular-nums"
              />
            </div>
          </div>
          <div>
            <label htmlFor="op-company" className="mb-1 block text-xs font-semibold text-[#7A899E]">
              Company Name
            </label>
            <input
              id="op-company"
              value={opCompany}
              onChange={(e) => setOpCompany(e.target.value)}
              className="h-11 w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3 text-sm text-[#F3F6F9]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="op-sector" className="mb-1 block text-xs font-semibold text-[#7A899E]">
                Sector
              </label>
              <select
                id="op-sector"
                value={opSector}
                onChange={(e) => setOpSector(e.target.value)}
                className="h-11 w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3 text-sm text-[#F3F6F9]"
              >
                {SECTORS.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="op-date" className="mb-1 block text-xs font-semibold text-[#7A899E]">
                Report Date
              </label>
              <input
                id="op-date"
                type="date"
                value={opDate}
                onChange={(e) => setOpDate(e.target.value)}
                className="h-11 w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3 font-mono text-sm text-[#F3F6F9] tabular-nums"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setOpType("standard")}
              className={opType === "standard" ? "kyro-btn-primary" : "kyro-btn-secondary"}
            >
              USDC Pool
            </button>
            <button
              type="button"
              onClick={() => setOpType("token")}
              className={opType === "token" ? "kyro-btn-primary" : "kyro-btn-secondary"}
            >
              $KYRO Pool
            </button>
          </div>
          <button
            type="submit"
            disabled={busyAction === "create-pool"}
            className="kyro-btn-primary w-full"
          >
            {busyAction === "create-pool" ? "Deploying..." : "Deploy Team Pool"}
          </button>
        </form>

        <form onSubmit={handleSeedLiquidity} className="kyro-card space-y-4 p-5">
          <div>
            <h2 className="text-base font-semibold text-[#F3F6F9]">Seed Liquidity & Prize Boosts</h2>
            <p className="mt-0.5 text-xs text-[#7A899E]">
              Calls `Treasury.seedEarningsPool` (USDC) or `Treasury.fundTokenPoolBoost` ($KYRO).
            </p>
          </div>
          <div>
            <label htmlFor="seed-pool" className="mb-1 block text-xs font-semibold text-[#7A899E]">
              Target Pool
            </label>
            <select
              id="seed-pool"
              value={seedPoolAddr}
              onChange={(e) => setSeedPoolAddr(e.target.value)}
              className="h-11 w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3 text-sm text-[#F3F6F9]"
            >
              {pools.map((p) => (
                <option key={p.address} value={p.address}>
                  {p.ticker} · {p.poolType === "token" ? "$KYRO" : "USDC"} ({p.state})
                </option>
              ))}
            </select>
          </div>

          {selectedSeedPool?.poolType === "token" ? (
            <div>
              <label htmlFor="boost-amt" className="mb-1 block text-xs font-semibold text-[#7A899E]">
                Treasury Prize Boost ($KYRO)
              </label>
              <input
                id="boost-amt"
                type="number"
                min="1"
                value={boostAmt}
                onChange={(e) => setBoostAmt(e.target.value)}
                className="h-11 w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3 font-mono text-sm text-[#F3F6F9] tabular-nums"
              />
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="seed-beat" className="mb-1 block text-xs font-semibold text-[#7A899E]">
                  Beat Seed (USDC)
                </label>
                <input
                  id="seed-beat"
                  type="number"
                  min="0"
                  value={seedBeatAmt}
                  onChange={(e) => setSeedBeatAmt(e.target.value)}
                  className="h-11 w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3 font-mono text-sm text-[#F3F6F9] tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="seed-miss" className="mb-1 block text-xs font-semibold text-[#7A899E]">
                  Miss Seed (USDC)
                </label>
                <input
                  id="seed-miss"
                  type="number"
                  min="0"
                  value={seedMissAmt}
                  onChange={(e) => setSeedMissAmt(e.target.value)}
                  className="h-11 w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3 font-mono text-sm text-[#F3F6F9] tabular-nums"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={!selectedSeedPool || busyAction === "seed"}
            className="kyro-btn-primary w-full"
          >
            <Coins className="h-4 w-4" aria-hidden="true" />
            {busyAction === "seed" ? "Funding..." : "Execute Treasury Allocation"}
          </button>
        </form>
      </div>

      {/* Tab 2: Resolver Console */}
      <div
        role="tabpanel"
        aria-labelledby="admin-tab-resolver"
        hidden={activeTab !== "resolver"}
        className="mt-6"
      >
        {loading ? (
          <div className="h-48 animate-pulse rounded-[14px] bg-[#0F1318]" />
        ) : (
          <div className="space-y-3">
            {pools.map((pool) => (
              <div
                key={pool.address}
                className="kyro-card flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-base font-bold text-[#F3F6F9]">
                      {pool.ticker}
                    </span>
                    <span className="kyro-chip text-[11px] uppercase">{pool.state}</span>
                    {pool.disputed && (
                      <span className="rounded-full border border-[rgba(245,158,11,0.36)] bg-[rgba(245,158,11,0.14)] px-2.5 py-0.5 text-[11px] font-semibold uppercase text-[#F59E0B]">
                        Disputed
                      </span>
                    )}
                    {pool.poolType === "token" && (
                      <span className="rounded-full border border-[rgba(0,200,5,0.32)] bg-[rgba(0,200,5,0.12)] px-2 py-0.5 text-[10px] font-semibold text-[#00C805]">
                        $KYRO POOL
                      </span>
                    )}
                  </div>
                  <p className="mt-1 font-mono text-xs text-[#94A3B8] tabular-nums">
                    Pool: {pool.settlementSymbol === "KYRO" ? formatKyro(pool.totalPool) : formatUsdc(pool.totalPool)} · Est EPS {pool.consensusEps} · Proposed: {pool.proposedOutcome} · Final: {pool.finalOutcome}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {pool.state === "Open" && (
                    <button
                      type="button"
                      disabled={busyAction === `lock-${pool.address}`}
                      onClick={async () => {
                        setBusyAction(`lock-${pool.address}`);
                        try {
                          if (isLiveTxReady && deployment) {
                            await runLiveTx(
                              pool.address as `0x${string}`,
                              pool.poolType === "token" ? tokenPoolAbi : earningsPoolAbi,
                              "lockPool",
                              []
                            );
                            await loadAdminData();
                          } else {
                            setPools((prev) =>
                              prev.map((p) =>
                                p.address === pool.address ? { ...p, state: "Locked" } : p
                              )
                            );
                          }
                          notify(`Locked ${pool.ticker} for earnings report.`, "info");
                        } catch (err) {
                          notify(
                            err instanceof Error ? err.message.slice(0, 140) : "Lock failed.",
                            "error"
                          );
                        } finally {
                          setBusyAction(null);
                        }
                      }}
                      className="kyro-btn-secondary min-h-[38px] px-3 text-xs"
                    >
                      {busyAction === `lock-${pool.address}` ? "Locking..." : "Lock Pool"}
                    </button>
                  )}

                  {(pool.state === "Locked" || pool.state === "Open") && (
                    <>
                      <button
                        type="button"
                        onClick={() => setResolverModal({ kind: "propose", pool, isBeat: true })}
                        className="kyro-btn-primary min-h-[38px] px-3 text-xs"
                      >
                        Propose Beat
                      </button>
                      <button
                        type="button"
                        onClick={() => setResolverModal({ kind: "propose", pool, isBeat: false })}
                        className="kyro-btn-miss min-h-[38px] px-3 text-xs"
                      >
                        Propose Miss
                      </button>
                    </>
                  )}

                  {pool.state === "Resolving" && pool.disputed && (
                    <button
                      type="button"
                      onClick={() => setResolverModal({ kind: "dispute", pool })}
                      className="kyro-btn-primary min-h-[38px] px-3 text-xs"
                    >
                      Resolve Dispute
                    </button>
                  )}

                  {pool.state === "Resolving" && !pool.disputed && (
                    <button
                      type="button"
                      disabled={busyAction === `finalize-${pool.address}`}
                      onClick={() => handleFinalizeOutcome(pool)}
                      className="kyro-btn-primary min-h-[38px] px-3 text-xs"
                    >
                      Finalize Outcome
                    </button>
                  )}

                  {pool.state !== "Settled" && pool.state !== "Cancelled" && (
                    <>
                      <button
                        type="button"
                        onClick={() => setResolverModal({ kind: "cancel", pool, slash: false })}
                        className="kyro-btn-secondary min-h-[38px] px-3 text-xs"
                      >
                        Cancel Pool
                      </button>
                      <button
                        type="button"
                        onClick={() => setResolverModal({ kind: "cancel", pool, slash: true })}
                        className="kyro-btn-miss min-h-[38px] px-3 text-xs"
                      >
                        Cancel & Slash
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Tab 3: Tier Granter Console */}
      <div
        role="tabpanel"
        aria-labelledby="admin-tab-grants"
        hidden={activeTab !== "grants"}
        className="mt-6 grid gap-6 lg:grid-cols-5"
      >
        <form onSubmit={handleGrantTier} className="kyro-card space-y-4 p-5 lg:col-span-2">
          <div>
            <h2 className="text-base font-semibold text-[#F3F6F9]">Grant Tier (Team Mark)</h2>
            <p className="mt-0.5 text-xs text-[#7A899E]">
              Grants never lower an earned tier and display the compact Team tag.
            </p>
          </div>
          <div>
            <label htmlFor="gt-addr" className="mb-1 block text-xs font-semibold text-[#7A899E]">
              Wallet Address
            </label>
            <input
              id="gt-addr"
              required
              placeholder="0x..."
              value={grantWallet}
              onChange={(e) => setGrantWallet(e.target.value)}
              className="h-11 w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3 font-mono text-sm text-[#F3F6F9]"
            />
          </div>
          <div>
            <label htmlFor="gt-tier" className="mb-1 block text-xs font-semibold text-[#7A899E]">
              Tier Level
            </label>
            <select
              id="gt-tier"
              value={grantTier}
              onChange={(e) => setGrantTier(Number(e.target.value) as TierId)}
              className="h-11 w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3 text-sm text-[#F3F6F9]"
            >
              {TIERS.map((t) => (
                <option key={t.id} value={t.id}>
                  Tier {t.id} · {t.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="gt-reason" className="mb-1 block text-xs font-semibold text-[#7A899E]">
              Reason
            </label>
            <input
              id="gt-reason"
              required
              value={grantReason}
              onChange={(e) => setGrantReason(e.target.value)}
              className="h-11 w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3 text-sm text-[#F3F6F9]"
            />
          </div>
          <div>
            <label htmlFor="gt-exp" className="mb-1 block text-xs font-semibold text-[#7A899E]">
              Expiry Date (optional; blank = no expiry)
            </label>
            <input
              id="gt-exp"
              type="date"
              value={grantExpiryDate}
              onChange={(e) => setGrantExpiryDate(e.target.value)}
              className="h-11 w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3 font-mono text-sm text-[#F3F6F9] tabular-nums"
            />
          </div>
          <button
            type="submit"
            disabled={busyAction === "grant-tier"}
            className="kyro-btn-primary w-full"
          >
            {busyAction === "grant-tier" ? "Granting..." : "Issue Team Tier Grant"}
          </button>
        </form>

        <div className="lg:col-span-3">
          <h2 className="mb-3 text-base font-semibold text-[#F3F6F9]">Active Team Grants</h2>
          {grants.length === 0 ? (
            <div className="kyro-card p-6 text-sm text-[#94A3B8]">
              No active Team tier grants found.
            </div>
          ) : (
            <div className="table-wrapper" tabIndex={0}>
              <table>
                <thead>
                  <tr>
                    <th scope="col">Wallet</th>
                    <th scope="col">Granted Tier</th>
                    <th scope="col">Reason</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {grants.map((g) => (
                    <tr
                      key={g.address}
                      style={
                        {
                          "--label-2": '"Granted Tier"',
                          "--label-3": '"Reason"',
                          "--label-4": '"Action"',
                        } as React.CSSProperties
                      }
                    >
                      <th scope="row" className="font-mono text-xs tabular-nums">
                        {formatAddress(g.address, 6)}
                      </th>
                      <td>
                        <TierBadgeIcon tier={g.tier} size={24} isTeamGranted showLabel />
                      </td>
                      <td className="text-xs text-[#94A3B8]">{g.reason}</td>
                      <td>
                        <button
                          type="button"
                          disabled={busyAction === `end-grant-${g.address}`}
                          onClick={() => handleEndGrant(g.address)}
                          className="kyro-btn-secondary min-h-[34px] px-3 text-xs"
                        >
                          End Grant
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Tab 4: Pauser Emergency Control */}
      <div
        role="tabpanel"
        aria-labelledby="admin-tab-pauser"
        hidden={activeTab !== "pauser"}
        className="mt-6"
      >
        <div className="kyro-card max-w-[720px] space-y-5 p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-[#F3F6F9]">
                Emergency Betting Circuit Breaker
              </h2>
              <p className="mt-1 text-sm text-[#94A3B8]">
                Current status:{" "}
                <span
                  className={`font-mono font-semibold ${
                    bettingPaused ? "text-[#F59E0B]" : "text-[#00C805]"
                  }`}
                >
                  {bettingPaused ? "PAUSED" : "ACTIVE"}
                </span>
              </p>
            </div>
            <button
              type="button"
              disabled={busyAction === "toggle-pause"}
              onClick={handleTogglePause}
              className={bettingPaused ? "kyro-btn-primary shrink-0" : "kyro-btn-miss shrink-0"}
            >
              {bettingPaused ? (
                <>
                  <PlayCircle className="h-4 w-4" aria-hidden="true" />
                  Resume Betting
                </>
              ) : (
                <>
                  <PauseCircle className="h-4 w-4" aria-hidden="true" />
                  Pause Betting
                </>
              )}
            </button>
          </div>

          <div className="flex items-start gap-3 rounded-[10px] border border-[rgba(245,158,11,0.36)] bg-[rgba(245,158,11,0.12)] p-4">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#F59E0B]" aria-hidden="true" />
            <p className="text-sm font-medium text-[#F3F6F9]">
              Pausing halts new bets only — winner claims, refunds, and token unlocks ALWAYS remain active.
            </p>
          </div>

          <div className="flex items-start gap-2.5 text-xs text-[#94A3B8]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#00C805]" aria-hidden="true" />
            <span>
              Enforced at the smart contract level: `claimPayout`, `claimRefund`, `RewardsManager` claims, and `ConvictionLock.unlock` never check `bettingPaused`.
            </span>
          </div>
        </div>
      </div>

      {/* Resolver Native Dialog */}
      <dialog
        ref={dialogRef}
        {...({ closedby: "any" } as Record<string, string>)}
        aria-labelledby="resolver-modal-title"
        onClose={() => setResolverModal(null)}
        onClick={(e) => attachLightDismissFallback(dialogRef.current, e)}
        className="w-full max-w-[480px]"
      >
        <div className="flex items-center justify-between border-b border-[rgba(255,255,255,0.08)] px-5 py-4">
          <h2 id="resolver-modal-title" className="text-base font-semibold text-[#F3F6F9]">
            {resolverModal?.kind === "propose" &&
              `Propose ${resolverModal.isBeat ? "BEAT" : "MISS"} · ${resolverModal.pool.ticker}`}
            {resolverModal?.kind === "dispute" &&
              `Resolve Dispute · ${resolverModal.pool.ticker}`}
            {resolverModal?.kind === "cancel" &&
              `${resolverModal.slash ? "Cancel & Slash Bond" : "Cancel Pool"} · ${resolverModal.pool.ticker}`}
          </h2>
          <form method="dialog">
            <button
              type="submit"
              aria-label="Close modal"
              className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] text-[#94A3B8] hover:text-[#F3F6F9]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </div>

        <form onSubmit={handleConfirmResolverAction} className="space-y-4 p-5">
          {resolverModal?.kind === "propose" && (
            <div>
              <label htmlFor="res-evidence" className="mb-1.5 block text-xs font-semibold text-[#7A899E]">
                Evidence URI (SEC Filing / Earnings Release)
              </label>
              <input
                id="res-evidence"
                required
                value={evidenceUri}
                onChange={(e) => setEvidenceUri(e.target.value)}
                className="h-11 w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3 text-sm text-[#F3F6F9]"
              />
              <p className="mt-2 text-xs text-[#7A899E]">
                Opens the 24-hour permissionless dispute window before finalization.
              </p>
            </div>
          )}

          {resolverModal?.kind === "dispute" && (
            <div className="space-y-4">
              <div>
                <span className="mb-1.5 block text-xs font-semibold text-[#7A899E]">
                  Final Outcome
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setResolveBeat(true)}
                    className={resolveBeat ? "kyro-btn-primary" : "kyro-btn-secondary"}
                  >
                    BEAT
                  </button>
                  <button
                    type="button"
                    onClick={() => setResolveBeat(false)}
                    className={!resolveBeat ? "kyro-btn-miss" : "kyro-btn-secondary"}
                  >
                    MISS
                  </button>
                </div>
              </div>
              <div>
                <span className="mb-1.5 block text-xs font-semibold text-[#7A899E]">
                  Challenger Dispute Bond (250 USDC)
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setUpholdChallenger(true)}
                    className={upholdChallenger ? "kyro-btn-primary" : "kyro-btn-secondary"}
                  >
                    Uphold & Refund
                  </button>
                  <button
                    type="button"
                    onClick={() => setUpholdChallenger(false)}
                    className={!upholdChallenger ? "kyro-btn-miss" : "kyro-btn-secondary"}
                  >
                    Reject & Slash
                  </button>
                </div>
              </div>
            </div>
          )}

          {resolverModal?.kind === "cancel" && (
            <div>
              <label htmlFor="res-cancel" className="mb-1.5 block text-xs font-semibold text-[#7A899E]">
                Cancellation Reason
              </label>
              <textarea
                id="res-cancel"
                required
                rows={3}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] p-3 text-sm text-[#F3F6F9]"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={busyAction !== null}
            className="kyro-btn-primary w-full"
          >
            Confirm Action
          </button>
        </form>
      </dialog>
    </div>
  );
}
