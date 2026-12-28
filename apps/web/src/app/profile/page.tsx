"use client";

import { getRpcUrlForChain } from "@/lib/web3/wagmi-config";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Award,
  ExternalLink,
  History,
  ShieldCheck,
  Trophy,
  User,
} from "lucide-react";
import { createPublicClient, http } from "viem";
import {
  TIERS,
  formatAddress,
  formatKyro,
  formatUsdc,
  getChainById,
  getDeploymentByChainId,
  getExplorerAddressUrl,
  tierBadgeAbi,
  type LeaderboardRowDTO,
  type TierEventDTO,
} from "@kyro/shared";
import { useKyroAuth } from "@/lib/web3/auth-context";
import { TierBadgeIcon } from "@/components/brand/TierBadgeIcon";

type ProfileTab = "profile" | "leaderboard";

function decodeTokenUriSvg(tokenUri: string): string | null {
  try {
    if (tokenUri.startsWith("data:application/json;base64,")) {
      const jsonStr = atob(tokenUri.slice("data:application/json;base64,".length));
      const parsed = JSON.parse(jsonStr) as { image?: string };
      if (typeof parsed.image === "string" && parsed.image.startsWith("data:image/svg+xml")) {
        return parsed.image;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export default function ProfilePage() {
  const {
    address,
    isConnected,
    chainId,
    mode,
    tierProfile,
    userDashboard,
    openAuthModal,
    contractsReady,
  } = useKyroAuth();

  const [activeTab, setActiveTab] = useState<ProfileTab>("profile");
  const [leaderboard, setLeaderboard] = useState<LeaderboardRowDTO[]>([]);
  const [loadingBoard, setLoadingBoard] = useState(true);
  const [badgeTokenId, setBadgeTokenId] = useState<string | null>(null);
  const [liveBadgeImageUri, setLiveBadgeImageUri] = useState<string | null>(null);

  const deployment = useMemo(() => getDeploymentByChainId(chainId), [chainId]);
  const chain = useMemo(() => getChainById(chainId), [chainId]);
  const isLiveReadReady = Boolean(contractsReady && mode === "live" && isConnected && deployment && address);

  useEffect(() => {
    let active = true;
    fetch("/api/leaderboard?limit=50")
      .then((res) => res.json())
      .then((data: { rows?: LeaderboardRowDTO[] }) => {
        if (active) setLeaderboard(data.rows ?? []);
      })
      .catch(() => {
        if (active) setLeaderboard([]);
      })
      .finally(() => {
        if (active) setLoadingBoard(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isLiveReadReady || !deployment || !chain || !address) {
      setBadgeTokenId(null);
      setLiveBadgeImageUri(null);
      return;
    }
    let cancelled = false;
    const rpc = getRpcUrlForChain(chain.id);
    const client = createPublicClient({ chain, transport: http(rpc) });

    client
      .readContract({
        address: deployment.tierBadge,
        abi: tierBadgeAbi,
        functionName: "tokenIdOf",
        args: [address],
      })
      .then(async (tid) => {
        if (cancelled) return;
        if (tid === 0n) {
          setBadgeTokenId(null);
          setLiveBadgeImageUri(null);
          return;
        }
        setBadgeTokenId(tid.toString());
        const uri = await client.readContract({
          address: deployment.tierBadge,
          abi: tierBadgeAbi,
          functionName: "tokenURI",
          args: [tid],
        });
        if (!cancelled && typeof uri === "string") {
          setLiveBadgeImageUri(decodeTokenUriSvg(uri));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setBadgeTokenId(null);
          setLiveBadgeImageUri(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isLiveReadReady, deployment, chain, address]);

  const effectiveTier = tierProfile?.effectiveTier ?? 1;
  const earnedTier = tierProfile?.earnedTier ?? 1;
  const currentTierMeta = TIERS.find((t) => t.id === effectiveTier) ?? TIERS[0];
  const nextTierMeta = tierProfile?.nextTier
    ? TIERS.find((t) => t.id === tierProfile.nextTier) ?? null
    : null;
  const tierHistory: TierEventDTO[] = userDashboard?.tierHistory ?? [];
  const badgeExplorerUrl = deployment ? getExplorerAddressUrl(chainId, deployment.tierBadge) : null;

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      setActiveTab((prev) => (prev === "profile" ? "leaderboard" : "profile"));
    }
  };

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#7A899E]">
            Identity & Standing
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-[-0.02em] text-[#F3F6F9] sm:text-3xl">
            Profile & Leaderboard
          </h1>
          <p className="mt-1.5 text-sm text-[#94A3B8]">
            Inspect your soulbound ERC-721 tier badge, tier progression history, and protocol rankings.
          </p>
        </div>

        <Link href="/tiers" className="kyro-btn-secondary shrink-0">
          Compare Tiers
        </Link>
      </div>

      {/* Accessible Tabs */}
      <div
        role="tablist"
        aria-label="Profile views"
        onKeyDown={handleTabKeyDown}
        className="mt-6 flex border-b border-[rgba(255,255,255,0.08)]"
      >
        <button
          type="button"
          role="tab"
          id="tab-profile"
          aria-selected={activeTab === "profile"}
          tabIndex={activeTab === "profile" ? 0 : -1}
          onClick={() => setActiveTab("profile")}
          className={`relative inline-flex min-h-[44px] items-center gap-2 px-4 text-sm font-semibold transition-colors ${
            activeTab === "profile"
              ? "text-[#F3F6F9]"
              : "text-[#94A3B8] hover:text-[#F3F6F9]"
          }`}
        >
          <User className="h-4 w-4" aria-hidden="true" />
          Profile & Badge
          {activeTab === "profile" && (
            <span
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-[3px] rounded-t-full bg-[#00C805]"
            />
          )}
        </button>

        <button
          type="button"
          role="tab"
          id="tab-leaderboard"
          aria-selected={activeTab === "leaderboard"}
          tabIndex={activeTab === "leaderboard" ? 0 : -1}
          onClick={() => setActiveTab("leaderboard")}
          className={`relative inline-flex min-h-[44px] items-center gap-2 px-4 text-sm font-semibold transition-colors ${
            activeTab === "leaderboard"
              ? "text-[#F3F6F9]"
              : "text-[#94A3B8] hover:text-[#F3F6F9]"
          }`}
        >
          <Trophy className="h-4 w-4" aria-hidden="true" />
          Leaderboard
          {activeTab === "leaderboard" && (
            <span
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-[3px] rounded-t-full bg-[#00C805]"
            />
          )}
        </button>
      </div>

      {/* Tab Panel 1: Profile & Badge */}
      <div
        role="tabpanel"
        aria-labelledby="tab-profile"
        hidden={activeTab !== "profile"}
        className="mt-6"
      >
        {!isConnected && (
          <div className="kyro-card-accent mb-6 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#F3F6F9]">
                Connect a wallet to view your personal tier badge
              </h2>
              <p className="mt-0.5 text-sm text-[#94A3B8]">
                Every wallet mints a soulbound TierBadge ERC-721 tracking earned and Team-granted tier status.
              </p>
            </div>
            <button type="button" onClick={openAuthModal} className="kyro-btn-primary shrink-0">
              Connect Wallet
            </button>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-3">
          {/* Main Badge Card */}
          <div className="kyro-card-accent flex flex-col items-center p-6 text-center lg:col-span-1">
            {liveBadgeImageUri ? (
              <div className="flex flex-col items-center gap-2">
                <img
                  src={liveBadgeImageUri}
                  alt={`${currentTierMeta.name} on-chain soulbound badge`}
                  width={128}
                  height={128}
                  className="rounded-[12px]"
                />
                {tierProfile?.isGranted && (
                  <span className="inline-flex items-center rounded-full border border-[rgba(0,200,5,0.32)] bg-[rgba(0,200,5,0.12)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.05em] text-[#00C805]">
                    Team
                  </span>
                )}
              </div>
            ) : (
              <TierBadgeIcon
                tier={effectiveTier}
                size={128}
                isTeamGranted={Boolean(tierProfile?.isGranted)}
                showLabel
              />
            )}

            <h2 className="mt-3 text-xl font-bold text-[#F3F6F9]">
              Tier {effectiveTier} · {currentTierMeta.name}
            </h2>
            <p className="mt-1 font-mono text-xs text-[#94A3B8] tabular-nums">
              {address ? formatAddress(address, 6) : "Not connected"}
            </p>

            {tierProfile?.isGranted && (
              <div className="mt-4 w-full rounded-[10px] border border-[rgba(0,200,5,0.32)] bg-[rgba(0,200,5,0.1)] p-3 text-left text-xs">
                <p className="font-semibold text-[#00C805]">Granted by Team</p>
                <p className="mt-1 text-[#F3F6F9]">
                  {tierProfile.grantedReason || "Community / partner elevation"}
                </p>
                <p className="mt-1 font-mono text-[#94A3B8] tabular-nums">
                  Expires:{" "}
                  {tierProfile.grantedExpiresAt === 0
                    ? "No expiry"
                    : new Date(tierProfile.grantedExpiresAt * 1000).toLocaleDateString("en-US", {
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                      })}
                </p>
                <p className="mt-1 text-[#7A899E]">
                  Earned tier underneath: Tier {earnedTier} ({TIERS[earnedTier - 1].name})
                </p>
              </div>
            )}
          </div>

          {/* Volume Progression + Soulbound Inspector */}
          <div className="space-y-6 lg:col-span-2">
            <section className="kyro-card p-5" aria-labelledby="progress-heading">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 id="progress-heading" className="text-base font-semibold text-[#F3F6F9]">
                  Lifetime Volume Progression
                </h3>
                <span className="font-mono text-xs text-[#00C805] tabular-nums">
                  Earned tier never drops
                </span>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-3">
                <div className="rounded-[10px] bg-[#151B22] p-3.5">
                  <p className="text-xs text-[#7A899E]">Lifetime Wagered</p>
                  <p className="mt-1 font-mono text-xl font-semibold text-[#F3F6F9] tabular-nums">
                    {formatUsdc(tierProfile?.lifetimeWageredUsdc ?? 0, { decimals: 0 })}
                  </p>
                </div>
                <div className="rounded-[10px] bg-[#151B22] p-3.5">
                  <p className="text-xs text-[#7A899E]">Bonus-Back Rate</p>
                  <p className="mt-1 font-mono text-xl font-semibold text-[#00C805] tabular-nums">
                    {((tierProfile?.bonusBackBps ?? 500) / 100).toFixed(0)}%
                  </p>
                </div>
                <div className="rounded-[10px] bg-[#151B22] p-3.5">
                  <p className="text-xs text-[#7A899E]">Effective Fee</p>
                  <p className="mt-1 font-mono text-xl font-semibold text-[#F3F6F9] tabular-nums">
                    {((tierProfile?.effectiveFeeBps ?? 250) / 100).toFixed(2)}%
                  </p>
                </div>
              </div>

              <div className="mt-5">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="text-[#94A3B8]">
                    {nextTierMeta
                      ? `Progress to Tier ${nextTierMeta.id} (${nextTierMeta.name})`
                      : "Maximum tier reached (Apex)"}
                  </span>
                  <span className="font-mono text-[#F3F6F9] tabular-nums">
                    {nextTierMeta
                      ? `${formatUsdc(tierProfile?.lifetimeWageredUsdc ?? 0, { decimals: 0 })} / ${formatUsdc(nextTierMeta.thresholdUsdc, { decimals: 0 })}`
                      : "100%"}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#151B22]">
                  <div
                    className="h-full rounded-full bg-[#00C805]"
                    style={{
                      width: `${nextTierMeta ? Math.min(100, Math.max(0, tierProfile?.progressToNextPct ?? 0)) : 100}%`,
                    }}
                  />
                </div>
              </div>
            </section>

            {/* On-Chain Soulbound Badge Inspector */}
            <section className="kyro-card p-5" aria-labelledby="inspector-heading">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Award className="h-4 w-4 text-[#00C805]" aria-hidden="true" />
                  <h3 id="inspector-heading" className="text-base font-semibold text-[#F3F6F9]">
                    On-Chain Soulbound Badge Inspector
                  </h3>
                </div>
                <span className="rounded-full border border-[rgba(56,189,248,0.32)] bg-[rgba(56,189,248,0.12)] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#38BDF8]">
                  Non-Transferable ERC-721
                </span>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="space-y-2 rounded-[10px] bg-[#151B22] p-3.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[#7A899E]">Token ID</span>
                    <span className="font-mono font-semibold text-[#F3F6F9] tabular-nums">
                      {badgeTokenId ? `#${badgeTokenId}` : "Preview (unminted)"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#7A899E]">Contract</span>
                    <span className="font-mono text-[#94A3B8] tabular-nums">
                      {deployment ? (
                        badgeExplorerUrl ? (
                          <a
                            href={badgeExplorerUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[#38BDF8] hover:underline"
                          >
                            {formatAddress(deployment.tierBadge)}
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        ) : (
                          formatAddress(deployment.tierBadge)
                        )
                      ) : (
                        "TierBadge.sol"
                      )}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#7A899E]">Metadata source</span>
                    <span className="font-mono text-[#F3F6F9]">
                      {liveBadgeImageUri ? "Live tokenURI() SVG" : "On-chain SVG mirror"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#7A899E]">Transfers</span>
                    <span className="inline-flex items-center gap-1 text-[#00C805]">
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      Reverts in _update
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-[10px] bg-[#151B22] p-3.5">
                  <div className="text-xs">
                    <p className="font-semibold text-[#F3F6F9]">SVG Badge Preview</p>
                    <p className="mt-1 text-[#7A899E]">
                      Updates automatically via ERC-4906 `MetadataUpdate` whenever tier or grant changes.
                    </p>
                  </div>
                  <div className="ml-3 shrink-0">
                    {liveBadgeImageUri ? (
                      <img
                        src={liveBadgeImageUri}
                        alt="Live badge SVG"
                        width={64}
                        height={64}
                        className="rounded-[8px]"
                      />
                    ) : (
                      <TierBadgeIcon
                        tier={effectiveTier}
                        size={48}
                        isTeamGranted={Boolean(tierProfile?.isGranted)}
                      />
                    )}
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>

        {/* Tier History Timeline */}
        <section className="mt-8" aria-labelledby="tier-history-heading">
          <div className="mb-3 flex items-center gap-2">
            <History className="h-4 w-4 text-[#00C805]" aria-hidden="true" />
            <h3 id="tier-history-heading" className="text-lg font-semibold text-[#F3F6F9]">
              Tier History
            </h3>
          </div>

          {tierHistory.length === 0 ? (
            <div className="kyro-card p-6 text-sm text-[#94A3B8]">
              No tier transition events recorded for this wallet yet.
            </div>
          ) : (
            <ol className="space-y-3">
              {tierHistory.map((ev) => (
                <li
                  key={ev.id}
                  className="kyro-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-3">
                    <TierBadgeIcon
                      tier={ev.newTier}
                      size={24}
                      isTeamGranted={ev.eventType === "TierGranted"}
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-[#00C805]">
                          {ev.eventType}
                        </span>
                        <span className="text-sm font-semibold text-[#F3F6F9]">
                          {ev.previousTier > 0
                            ? `${TIERS[ev.previousTier - 1].name} → ${TIERS[ev.newTier - 1].name}`
                            : `Minted ${TIERS[ev.newTier - 1].name}`}
                        </span>
                      </div>
                      {ev.reason && (
                        <p className="mt-0.5 text-xs text-[#94A3B8]">{ev.reason}</p>
                      )}
                      {ev.grantedBy && (
                        <p className="mt-0.5 font-mono text-[11px] text-[#7A899E] tabular-nums">
                          By {formatAddress(ev.grantedBy)}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="text-left font-mono text-xs text-[#7A899E] tabular-nums sm:text-right">
                    {new Date(ev.timestamp * 1000).toLocaleDateString("en-US", {
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                    })}
                    {ev.expiresAt && ev.expiresAt > 0 && (
                      <span className="block text-[11px]">
                        Exp:{" "}
                        {new Date(ev.expiresAt * 1000).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                        })}
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      {/* Tab Panel 2: Leaderboard */}
      <div
        role="tabpanel"
        aria-labelledby="tab-leaderboard"
        hidden={activeTab !== "leaderboard"}
        className="mt-6"
      >
        {loadingBoard ? (
          <div className="h-64 animate-pulse rounded-[14px] bg-[#0F1318]" />
        ) : leaderboard.length === 0 ? (
          <div className="kyro-card p-6 text-center text-sm text-[#94A3B8]">
            No leaderboard entries yet.
          </div>
        ) : (
          <div className="table-wrapper" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th scope="col">Rank / Trader</th>
                  <th scope="col">Tier</th>
                  <th scope="col">Lifetime Wagered</th>
                  <th scope="col">Win Rate</th>
                  <th scope="col">Net Profit</th>
                  <th scope="col">$KYRO Earned</th>
                </tr>
              </thead>
              <tbody>
                {leaderboard.map((row) => {
                  const isYou =
                    Boolean(address) &&
                    row.address.toLowerCase() === address!.toLowerCase();
                  return (
                    <tr
                      key={row.address}
                      style={
                        {
                          "--label-2": '"Tier"',
                          "--label-3": '"Lifetime Wagered"',
                          "--label-4": '"Win Rate"',
                          "--label-5": '"Net Profit"',
                          "--label-6": '"$KYRO Earned"',
                        } as React.CSSProperties
                      }
                    >
                      <th scope="row">
                        <div className="flex items-center gap-3">
                          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#151B22] font-mono text-xs font-semibold text-[#F3F6F9] tabular-nums">
                            {row.rank}
                          </span>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-sm font-medium text-[#F3F6F9] tabular-nums">
                                {row.displayName || formatAddress(row.address)}
                              </span>
                              {isYou && (
                                <span className="rounded-full bg-[rgba(0,200,5,0.14)] px-2 py-0.5 text-[10px] font-semibold uppercase text-[#00C805]">
                                  You
                                </span>
                              )}
                            </div>
                            {row.displayName && (
                              <span className="font-mono text-[11px] font-normal text-[#7A899E] tabular-nums">
                                {formatAddress(row.address)}
                              </span>
                            )}
                          </div>
                        </div>
                      </th>
                      <td>
                        <TierBadgeIcon
                          tier={row.effectiveTier}
                          size={24}
                          isTeamGranted={row.isGranted}
                          showLabel
                        />
                      </td>
                      <td className="font-mono text-sm text-[#F3F6F9] tabular-nums">
                        {formatUsdc(row.lifetimeWageredUsdc, { decimals: 0 })}
                      </td>
                      <td className="font-mono text-sm text-[#94A3B8] tabular-nums">
                        {row.winRatePct.toFixed(1)}%{" "}
                        <span className="text-xs text-[#7A899E]">
                          ({row.winCount}/{row.totalBets})
                        </span>
                      </td>
                      <td
                        className={`font-mono text-sm font-semibold tabular-nums ${
                          row.netProfitUsdc >= 0 ? "text-[#00C805]" : "text-[#FF3C7E]"
                        }`}
                      >
                        {row.netProfitUsdc >= 0 ? "+" : ""}
                        {formatUsdc(row.netProfitUsdc)}
                      </td>
                      <td className="font-mono text-sm text-[#F3F6F9] tabular-nums">
                        {formatKyro(row.bonusEarnedKyro)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
