"use client";

import { getActiveDeployment, getRpcUrlForChain } from "@/lib/web3/wagmi-config";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  Lightbulb,
  Lock,
  MinusCircle,
  ThumbsDown,
  ThumbsUp,
  Vote,
  X,
} from "lucide-react";
import { createPublicClient, formatUnits, http } from "viem";
import {
  GOVERNOR_TIMELOCK_SECONDS,
  MAX_PROTOCOL_FEE_BPS,
  SECTORS,
  formatAddress,
  formatCountdown,
  formatKyro,
  getChainById,
  kyroGovernorAbi,
  kyroTokenAbi,
  type ProposalDTO,
  type TickerSuggestionDTO,
} from "@kyro/shared";
import { useKyroAuth } from "@/lib/web3/auth-context";
import { buildSuggestionMessage } from "@/lib/web3/governance-message";
import { TierBadgeIcon } from "@/components/brand/TierBadgeIcon";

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

export default function GovernancePage() {
  const {
    address,
    isConnected,
    chainId,
    mode,
    tierProfile,
    userDashboard,
    openAuthModal,
    getWalletClient,
    notify,
    contractsReady,
  } = useKyroAuth();

  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));
  const [proposals, setProposals] = useState<ProposalDTO[]>([]);
  const [suggestions, setSuggestions] = useState<TickerSuggestionDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [votingPowerKyro, setVotingPowerKyro] = useState<number | null>(null);
  const [isDelegated, setIsDelegated] = useState(false);
  const [votedMap, setVotedMap] = useState<Record<string, "for" | "against" | "abstain">>({});
  const [upvotedMap, setUpvotedMap] = useState<Record<string, boolean>>({});
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Suggest Ticker modal state
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [ticker, setTicker] = useState("");
  const [company, setCompany] = useState("");
  const [sector, setSector] = useState<string>(SECTORS[0]);
  const [expectedDate, setExpectedDate] = useState(() => {
    const d = new Date(Date.now() + 14 * 86_400_000);
    return d.toISOString().slice(0, 10);
  });
  const [rationale, setRationale] = useState("");
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  const deployment = useMemo(() => getActiveDeployment(chainId), [chainId]);
  const chain = useMemo(() => getChainById(chainId), [chainId]);
  const isLiveTxReady = Boolean(contractsReady && mode === "live" && isConnected && deployment);
  const kyroBalance = userDashboard?.balances.kyro ?? 0;
  const effectiveTier = tierProfile?.effectiveTier ?? 1;
  const canSuggestTicker = effectiveTier >= 3;

  const loadGovernance = useCallback(async () => {
    try {
      const res = await fetch("/api/governance");
      const data = (await res.json()) as {
        proposals?: ProposalDTO[];
        suggestions?: TickerSuggestionDTO[];
      };
      setProposals(data.proposals ?? []);
      setSuggestions(data.suggestions ?? []);
    } catch {
      setProposals([]);
      setSuggestions([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGovernance();
  }, [loadGovernance]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (suggestOpen && !dialog.open) dialog.showModal();
    else if (!suggestOpen && dialog.open) dialog.close();
  }, [suggestOpen]);

  // Read live voting power & delegation status if connected on-chain
  useEffect(() => {
    if (!isLiveTxReady || !deployment || !chain || !address) {
      setVotingPowerKyro(null);
      return;
    }
    let cancelled = false;
    const rpc = getRpcUrlForChain(chain.id);
    const client = createPublicClient({ chain, transport: http(rpc) });
    Promise.all([
      client.readContract({
        address: deployment.kyroToken,
        abi: kyroTokenAbi,
        functionName: "getVotes",
        args: [address],
      }),
      client.readContract({
        address: deployment.kyroToken,
        abi: kyroTokenAbi,
        functionName: "delegates",
        args: [address],
      }),
    ])
      .then(([votes, delegatee]) => {
        if (cancelled) return;
        setVotingPowerKyro(Number(formatUnits(votes, 18)));
        setIsDelegated(delegatee !== "0x0000000000000000000000000000000000000000");
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isLiveTxReady, deployment, chain, address]);

  const displayedPower = votingPowerKyro ?? 0;

  const handleDelegateSelf = async () => {
    if (!address) {
      openAuthModal();
      return;
    }
    if (!isLiveTxReady || !deployment || !chain) {
      notify("On-chain contracts are not deployed on this network yet. Delegation is unavailable.", "error");
      return;
    }
    setBusyAction("delegate");
    try {
      const walletClient = await getWalletClient();
      if (!walletClient?.account) throw new Error("Wallet signer unavailable.");
      const rpc = getRpcUrlForChain(chain.id);
      const publicClient = createPublicClient({ chain, transport: http(rpc) });

      const txHash = await walletClient.writeContract({
        address: deployment.kyroToken,
        abi: kyroTokenAbi,
        functionName: "delegate",
        args: [address],
        account: walletClient.account,
        chain,
      });
      await publicClient.waitForTransactionReceipt({ hash: txHash });
      setIsDelegated(true);
      setVotingPowerKyro(kyroBalance);
      notify("Voting power delegated to your wallet.", "success");
    } catch (err) {
      notify(err instanceof Error ? err.message.slice(0, 140) : "Delegation failed.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleVote = async (proposal: ProposalDTO, choice: "for" | "against" | "abstain") => {
    if (!address) {
      openAuthModal();
      return;
    }
    if (!isLiveTxReady || !deployment || !chain || !/^\d+$/.test(proposal.id)) {
      notify("On-chain governance contract is not deployed on this network yet.", "error");
      return;
    }
    const supportCode = choice === "against" ? 0 : choice === "for" ? 1 : 2;
    const weight = Math.max(displayedPower, kyroBalance, 1);

    setBusyAction(`vote-${proposal.id}`);
    try {
      const walletClient = await getWalletClient();
      if (!walletClient?.account) throw new Error("Wallet signer unavailable.");
      const rpc = getRpcUrlForChain(chain.id);
      const publicClient = createPublicClient({ chain, transport: http(rpc) });

      const txHash = await walletClient.writeContract({
        address: deployment.governor,
        abi: kyroGovernorAbi,
        functionName: "castVote",
        args: [BigInt(proposal.id), supportCode],
        account: walletClient.account,
        chain,
      });
      await publicClient.waitForTransactionReceipt({ hash: txHash });
      setVotedMap((prev) => ({ ...prev, [proposal.id]: choice }));
      setProposals((prev) =>
        prev.map((p) => {
          if (p.id !== proposal.id) return p;
          return {
            ...p,
            forVotesKyro: p.forVotesKyro + (choice === "for" ? weight : 0),
            againstVotesKyro: p.againstVotesKyro + (choice === "against" ? weight : 0),
            abstainVotesKyro: p.abstainVotesKyro + (choice === "abstain" ? weight : 0),
          };
        })
      );
      notify(
        `Cast ${choice.toUpperCase()} vote on "${proposal.title}".`,
        "success"
      );
    } catch (err) {
      notify(err instanceof Error ? err.message.slice(0, 140) : "Vote failed.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleSubmitSuggestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!address) {
      openAuthModal();
      return;
    }
    setBusyAction("suggest");
    try {
      const walletClient = await getWalletClient();
      if (!walletClient?.account) {
        notify("Connect a signing wallet to authenticate your ticker suggestion.", "error");
        return;
      }
      const normalizedTicker = ticker.trim().toUpperCase();
      const timestamp = Math.floor(Date.now() / 1000);
      const message = buildSuggestionMessage({
        ticker: normalizedTicker,
        expectedReportDate: expectedDate,
        submittedBy: address,
        timestamp,
      });
      const signature = await walletClient.signMessage({
        account: walletClient.account,
        message,
      });

      const res = await fetch("/api/governance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticker: normalizedTicker,
          company: company.trim(),
          sector,
          expectedReportDate: expectedDate,
          rationale: rationale.trim(),
          submittedBy: address,
          timestamp,
          signature,
        }),
      });
      const data = (await res.json()) as { suggestion?: TickerSuggestionDTO; error?: string };
      if (!res.ok) {
        notify(data.error ?? "Suggestion rejected.", "error");
        return;
      }
      if (data.suggestion) {
        setSuggestions((prev) => [data.suggestion!, ...prev]);
      }
      setTicker("");
      setCompany("");
      setRationale("");
      setSuggestOpen(false);
      notify("Ticker suggestion posted to governance queue.", "success");
    } catch (err) {
      notify(err instanceof Error ? err.message.slice(0, 140) : "Failed to submit ticker suggestion.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#8A9AB0]">
            On-Chain Governance · 5d Vote · 48h Timelock
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-[-0.02em] text-[#F3F6F9] sm:text-3xl">
            Protocol Governance
          </h1>
          <p className="mt-1.5 text-sm text-[#A5B4C8]">
            Vote on ticker listings, protocol fee caps (hard-capped at {(MAX_PROTOCOL_FEE_BPS / 100).toFixed(0)}%), and treasury allocations.
          </p>
        </div>

        <button
          type="button"
          onClick={() => (isConnected ? setSuggestOpen(true) : openAuthModal())}
          className="kyro-btn-primary shrink-0"
        >
          <Lightbulb className="h-4 w-4" aria-hidden="true" />
          Suggest Ticker
        </button>
      </div>

      {/* Voting Power Card */}
      <section className="kyro-card-accent mt-6 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid flex-1 gap-4 sm:grid-cols-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.04em] text-[#8A9AB0]">
              $KYRO Balance
            </p>
            <p className="mt-1 font-mono text-xl font-semibold text-[#F3F6F9] tabular-nums">
              {formatKyro(kyroBalance)}
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.04em] text-[#8A9AB0]">
              Active Voting Power
            </p>
            <p className="mt-1 font-mono text-xl font-semibold text-[#5CE08B] tabular-nums">
              {formatKyro(displayedPower)}
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.04em] text-[#8A9AB0]">
              Governance Parameters
            </p>
            <p className="mt-1 font-mono text-sm text-[#A5B4C8] tabular-nums">
              5d vote · 4% quorum · {GOVERNOR_TIMELOCK_SECONDS / 3600}h delay
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={busyAction === "delegate" || (isDelegated && displayedPower > 0)}
          onClick={handleDelegateSelf}
          className={isDelegated ? "kyro-btn-secondary shrink-0" : "kyro-btn-primary shrink-0"}
        >
          <Vote className="h-4 w-4" aria-hidden="true" />
          {isDelegated ? "Delegated to Self" : busyAction === "delegate" ? "Delegating..." : "Delegate Votes"}
        </button>
      </section>

      {/* Proposals */}
      <section className="mt-8" aria-labelledby="proposals-heading">
        <h2 id="proposals-heading" className="mb-4 text-lg font-semibold tracking-[-0.01em] text-[#F3F6F9]">
          Active & Historical Proposals
        </h2>

        {loading ? (
          <div className="space-y-4">
            {[1, 2].map((n) => (
              <div key={n} className="h-48 animate-pulse rounded-[14px] bg-[#0F1318]" />
            ))}
          </div>
        ) : proposals.length === 0 ? (
          <div className="kyro-card p-6 text-center text-sm text-[#A5B4C8]">
            No governance proposals found yet.
          </div>
        ) : (
          <div className="space-y-4">
            {proposals.map((prop) => {
              const totalVotes = prop.forVotesKyro + prop.againstVotesKyro + prop.abstainVotesKyro;
              const forPct = totalVotes > 0 ? (prop.forVotesKyro / totalVotes) * 100 : 0;
              const againstPct = totalVotes > 0 ? (prop.againstVotesKyro / totalVotes) * 100 : 0;
              const abstainPct = totalVotes > 0 ? (prop.abstainVotesKyro / totalVotes) * 100 : 0;
              const quorumPct = Math.min(100, (totalVotes / Math.max(1, prop.quorumKyro)) * 100);
              const myVote = votedMap[prop.id];
              const isActive = prop.status === "Active" && prop.endTime > nowSec;
              const isQueued = prop.status === "Queued" || prop.status === "Succeeded";

              return (
                <article key={prop.id} className="kyro-card p-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="text-xs font-semibold uppercase tracking-[0.04em]"
                          style={{
                            borderColor:
                              prop.status === "Active"
                                ? "rgba(34,181,91,0.40)"
                                : prop.status === "Queued" || prop.status === "Executed"
                                  ? "rgba(56,189,248,0.32)"
                                  : "rgba(255,255,255,0.12)",
                            backgroundColor:
                              prop.status === "Active"
                                ? "rgba(34,181,91,0.14)"
                                : prop.status === "Queued" || prop.status === "Executed"
                                  ? "rgba(56,189,248,0.12)"
                                  : "#151B22",
                            color:
                              prop.status === "Active"
                                ? "#5CE08B"
                                : prop.status === "Queued" || prop.status === "Executed"
                                  ? "#38BDF8"
                                  : "#A5B4C8",
                          }}
                        >
                          {prop.status}
                        </span>
                        <span className="kyro-chip uppercase text-xs">{prop.category}</span>
                        {prop.targetValue && (
                          <span className="font-mono text-xs text-[#A5B4C8] tabular-nums">
                            Target: {prop.targetValue}
                          </span>
                        )}
                      </div>
                      <h3 className="mt-2.5 text-lg font-semibold text-[#F3F6F9]">
                        {prop.title}
                      </h3>
                      <p className="mt-1 text-sm text-[#A5B4C8]">{prop.description}</p>
                    </div>

                    <div className="shrink-0 text-left sm:text-right">
                      <p className="font-mono text-xs text-[#8A9AB0] tabular-nums">
                        {isActive
                          ? `Ends in ${formatCountdown(prop.endTime, nowSec)}`
                          : prop.status === "Queued" && prop.eta
                            ? `Timelock ${formatCountdown(prop.eta, nowSec)}`
                            : `By ${formatAddress(prop.proposer)}`}
                      </p>
                      <p className="mt-1 font-mono text-xs text-[#A5B4C8] tabular-nums">
                        Quorum: {quorumPct.toFixed(0)}% ({formatKyro(prop.quorumKyro, { compact: true })})
                      </p>
                    </div>
                  </div>

                  {/* Vote Breakdown Bar */}
                  <div className="mt-5">
                    <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#151B22]">
                      <div
                        className="h-full bg-[#22B55B]"
                        style={{ width: `${forPct}%` }}
                        aria-label={`For ${forPct.toFixed(1)}%`}
                      />
                      <div
                        className="h-full bg-[#DC2626]"
                        style={{ width: `${againstPct}%` }}
                        aria-label={`Against ${againstPct.toFixed(1)}%`}
                      />
                      <div
                        className="h-full bg-[#8A9AB0]"
                        style={{ width: `${abstainPct}%` }}
                        aria-label={`Abstain ${abstainPct.toFixed(1)}%`}
                      />
                    </div>
                    <div className="mt-2.5 grid gap-2 text-xs sm:grid-cols-3">
                      <div className="flex items-center justify-between rounded-[8px] bg-[#151B22] px-3 py-2">
                        <span className="font-semibold text-[#5CE08B]">FOR</span>
                        <span className="font-mono text-[#F3F6F9] tabular-nums">
                          {formatKyro(prop.forVotesKyro, { compact: true })} ({forPct.toFixed(1)}%)
                        </span>
                      </div>
                      <div className="flex items-center justify-between rounded-[8px] bg-[#151B22] px-3 py-2">
                        <span className="font-semibold text-[#F87171]">AGAINST</span>
                        <span className="font-mono text-[#F3F6F9] tabular-nums">
                          {formatKyro(prop.againstVotesKyro, { compact: true })} ({againstPct.toFixed(1)}%)
                        </span>
                      </div>
                      <div className="flex items-center justify-between rounded-[8px] bg-[#151B22] px-3 py-2">
                        <span className="font-semibold text-[#A5B4C8]">ABSTAIN</span>
                        <span className="font-mono text-[#F3F6F9] tabular-nums">
                          {formatKyro(prop.abstainVotesKyro, { compact: true })} ({abstainPct.toFixed(1)}%)
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Vote / Timelock Actions */}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[rgba(255,255,255,0.08)] pt-4">
                    {isActive ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={busyAction === `vote-${prop.id}`}
                          onClick={() => handleVote(prop, "for")}
                          className="kyro-btn-primary min-h-[40px] px-4 text-xs"
                        >
                          <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                          {myVote === "for" ? "Voted For" : "Vote For"}
                        </button>
                        <button
                          type="button"
                          disabled={busyAction === `vote-${prop.id}`}
                          onClick={() => handleVote(prop, "against")}
                          className="kyro-btn-miss min-h-[40px] px-4 text-xs"
                        >
                          <ThumbsDown className="h-3.5 w-3.5" aria-hidden="true" />
                          {myVote === "against" ? "Voted Against" : "Vote Against"}
                        </button>
                        <button
                          type="button"
                          disabled={busyAction === `vote-${prop.id}`}
                          onClick={() => handleVote(prop, "abstain")}
                          className="kyro-btn-secondary min-h-[40px] px-4 text-xs"
                        >
                          <MinusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          {myVote === "abstain" ? "Abstained" : "Abstain"}
                        </button>
                      </div>
                    ) : isQueued ? (
                      <div className="flex items-center gap-2 text-xs text-[#38BDF8]">
                        <Clock className="h-4 w-4" aria-hidden="true" />
                        <span>
                          {prop.eta && prop.eta <= nowSec
                            ? "48-hour Timelock elapsed — ready for execution."
                            : `Queued in 48-hour Timelock${prop.eta ? ` (${formatCountdown(prop.eta, nowSec)} remaining)` : ""}.`}
                        </span>
                      </div>
                    ) : prop.status === "Executed" ? (
                      <div className="flex items-center gap-2 text-xs text-[#5CE08B]">
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>Executed via TimelockController.</span>
                      </div>
                    ) : (
                      <span className="text-xs text-[#8A9AB0]">Voting closed.</span>
                    )}

                    <span className="font-mono text-xs text-[#8A9AB0] tabular-nums">
                      ID #{prop.id.slice(0, 10)}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Community Ticker Suggestions */}
      <section className="mt-10" aria-labelledby="suggestions-heading">
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 id="suggestions-heading" className="text-lg font-semibold tracking-[-0.01em] text-[#F3F6F9]">
              Ticker Suggestions Queue
            </h2>
            <p className="text-xs text-[#8A9AB0]">
              Submitting new tokenized-stock tickers is gated to Operator (Tier 3) and Apex (Tier 4).
            </p>
          </div>
          {!canSuggestTicker && (
            <Link
              href="/tiers"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F4C46B]"
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              Requires Operator (Tier 3) · View Tiers
            </Link>
          )}
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {suggestions.map((s) => {
            const upvoted = Boolean(upvotedMap[s.id]);
            return (
              <div key={s.id} className="kyro-card flex flex-col justify-between p-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-base font-bold text-[#F3F6F9]">
                      {s.ticker}
                    </span>
                    <span className="kyro-chip text-xs uppercase">{s.status}</span>
                  </div>
                  <p className="mt-0.5 text-sm text-[#A5B4C8]">{s.company}</p>
                  <p className="mt-2 text-xs leading-relaxed text-[#8A9AB0]">{s.rationale}</p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[rgba(255,255,255,0.08)] pt-3">
                  <div className="flex items-center gap-2">
                    <TierBadgeIcon tier={s.submitterTier} size={24} isTeamGranted={s.isGranted} />
                    <span className="font-mono text-xs text-[#8A9AB0] tabular-nums">
                      {formatAddress(s.submittedBy)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setUpvotedMap((prev) => ({ ...prev, [s.id]: !prev[s.id] }))
                    }
                    className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-[8px] border px-2.5 font-mono text-xs tabular-nums ${
                      upvoted
                        ? "border-[rgba(34,181,91,0.40)] bg-[rgba(34,181,91,0.14)] text-[#5CE08B]"
                        : "border-[rgba(255,255,255,0.1)] bg-[#151B22] text-[#A5B4C8] hover:text-[#F3F6F9]"
                    }`}
                  >
                    <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                    {s.upvotes + (upvoted ? 1 : 0)}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Suggest Ticker Native Dialog */}
      <dialog
        ref={dialogRef}
        {...({ closedby: "any" } as Record<string, string>)}
        aria-labelledby="suggest-dialog-title"
        onClose={() => setSuggestOpen(false)}
        onClick={(e) => attachLightDismissFallback(dialogRef.current, e)}
        className="w-full max-w-[480px]"
      >
        <div className="flex items-center justify-between border-b border-[rgba(255,255,255,0.08)] px-5 py-4">
          <h2 id="suggest-dialog-title" className="text-base font-semibold text-[#F3F6F9]">
            Suggest a Tokenized Ticker
          </h2>
          <form method="dialog">
            <button
              type="submit"
              aria-label="Close modal"
              className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] text-[#A5B4C8] hover:bg-[#1B222C] hover:text-[#F3F6F9]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </div>

        <div className="p-5">
          {!canSuggestTicker ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-[10px] border border-[rgba(240,178,74,0.34)] bg-[rgba(240,178,74,0.12)] p-4">
                <Lock className="mt-0.5 h-5 w-5 shrink-0 text-[#F4C46B]" aria-hidden="true" />
                <div className="text-sm">
                  <p className="font-semibold text-[#F3F6F9]">Operator (Tier 3) or Apex (Tier 4) required</p>
                  <p className="mt-1 text-xs text-[#A5B4C8]">
                    Your current tier is {tierProfile?.tierName ?? "Scout"}. Reach $10,000 cumulative wagered volume to unlock governance ticker suggestions.
                  </p>
                </div>
              </div>
              <Link href="/tiers" className="kyro-btn-primary w-full">
                Compare Tier Requirements
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmitSuggestion} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="sg-ticker" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.04em] text-[#8A9AB0]">
                    Ticker
                  </label>
                  <input
                    id="sg-ticker"
                    type="text"
                    required
                    maxLength={8}
                    placeholder="e.g. ARM"
                    value={ticker}
                    onChange={(e) => setTicker(e.target.value.toUpperCase())}
                    className="h-11 w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3 font-mono text-sm text-[#F3F6F9] focus:border-[#22B55B]"
                  />
                </div>
                <div>
                  <label htmlFor="sg-date" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.04em] text-[#8A9AB0]">
                    Expected Report
                  </label>
                  <input
                    id="sg-date"
                    type="date"
                    required
                    value={expectedDate}
                    onChange={(e) => setExpectedDate(e.target.value)}
                    className="h-11 w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3 font-mono text-sm text-[#F3F6F9] tabular-nums focus:border-[#22B55B]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="sg-company" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.04em] text-[#8A9AB0]">
                  Company Name
                </label>
                <input
                  id="sg-company"
                  type="text"
                  required
                  placeholder="Arm Holdings plc"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  className="h-11 w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3 text-sm text-[#F3F6F9] focus:border-[#22B55B]"
                />
              </div>

              <div>
                <label htmlFor="sg-sector" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.04em] text-[#8A9AB0]">
                  Sector
                </label>
                <select
                  id="sg-sector"
                  value={sector}
                  onChange={(e) => setSector(e.target.value)}
                  className="h-11 w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3 text-sm text-[#F3F6F9] focus:border-[#22B55B]"
                >
                  {SECTORS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="sg-rationale" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.04em] text-[#8A9AB0]">
                  Rationale (min 10 chars)
                </label>
                <textarea
                  id="sg-rationale"
                  required
                  minLength={10}
                  maxLength={400}
                  rows={3}
                  placeholder="Why should kyro list this earnings pool next?"
                  value={rationale}
                  onChange={(e) => setRationale(e.target.value)}
                  className="w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] p-3 text-sm text-[#F3F6F9] focus:border-[#22B55B]"
                />
              </div>

              <button
                type="submit"
                disabled={busyAction === "suggest"}
                className="kyro-btn-primary w-full"
              >
                {busyAction === "suggest" ? "Submitting..." : "Submit Ticker Suggestion"}
              </button>
            </form>
          )}
        </div>
      </dialog>
    </div>
  );
}
