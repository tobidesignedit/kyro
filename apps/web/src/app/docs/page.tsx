import React from "react";
import Link from "next/link";
import {
  BookOpen,
  Clock,
  ExternalLink,
  Scale,
  ShieldAlert,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { RULES_REVIEWED_AT } from "@/lib/pools/format";

const REPO_BASE = "https://github.com/tobidesignedit/kyro/blob/main";

export default function DocsPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-8 py-2">
      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="kyro-chip">
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            Protocol docs &amp; rules
          </span>
          <span className="kyro-chip font-mono tabular-nums">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            Verified {RULES_REVIEWED_AT}
          </span>
        </div>
        <h1 className="text-[28px] font-bold leading-tight tracking-[-0.02em] text-[#F3F6F9] sm:text-[34px]">
          Kyro Mechanics, Fees &amp; Settlement Rules
        </h1>
        <p className="max-w-3xl text-[15px] leading-relaxed text-[#A5B4C8]">
          Every claim on the Kyro interface maps directly to the smart contract source in the public repository. No legal entity, audit firm, or mainnet address is invented — pending items are marked explicitly.
        </p>
      </header>

      <div className="rounded-[14px] border border-[rgba(240,178,74,0.34)] bg-[rgba(240,178,74,0.08)] p-4 text-[14px] leading-relaxed text-[#F3F6F9]">
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#F4C46B]" aria-hidden="true" />
          <p>
            <strong className="font-semibold">Status notice:</strong> Smart contracts are unaudited and not yet deployed to Robinhood Chain Testnet or Mainnet. Demo/simulated balances are disabled in production. Independent security audit report, legal review, and production deployment addresses are{" "}
            <span className="font-medium text-[#F4C46B]">placeholders / to be confirmed</span>.{" "}
            <Link href="/trust#status" className="underline underline-offset-2 hover:text-white">
              Inspect full status
            </Link>
            .
          </p>
        </div>
      </div>

      {/* Quick anchor jump bar */}
      <nav aria-label="Docs sections" className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-[rgba(255,255,255,0.08)] pb-3">
        {[
          { href: "#parimutuel", label: "Zero house edge" },
          { href: "#fees", label: "Fees & discounts" },
          { href: "#bonuses", label: "$KYRO bonuses" },
          { href: "#eps-sources", label: "EPS rules & disputes" },
        ].map((item) => (
          <a
            key={item.href}
            href={item.href}
            className="inline-flex min-h-[44px] items-center text-sm font-semibold text-[#A5B4C8] transition-colors hover:text-[#F3F6F9] hover:underline hover:underline-offset-4"
          >
            {item.label}
          </a>
        ))}
      </nav>

      {/* Section 1: Zero house edge */}
      <section id="parimutuel" className="kyro-card scroll-mt-24 space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-xl font-bold text-[#F3F6F9]">
            <Scale className="h-5 w-5 text-[#A5B4C8]" aria-hidden="true" />
            Zero house edge (parimutuel pools)
          </h2>
          <span className="font-mono text-xs text-[#8A9AB0]">
            Reviewed {RULES_REVIEWED_AT}
          </span>
        </div>
        <p className="text-[15px] leading-relaxed text-[#A5B4C8]">
          Kyro does not take the opposite side of your bet or set fixed house odds. Every earnings event is a strictly collateralized parimutuel pool: winning participants split the losing side&apos;s deposits pro rata to their stake, minus the protocol fee on net profit.
        </p>
        <div className="rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#11161D] p-4 font-mono text-[13px] leading-relaxed text-[#F3F6F9]">
          <p>grossProfit = (userStake × losingPool) ÷ winningPool</p>
          <p>fee = (grossProfit × effectiveFeeBps) ÷ 10,000</p>
          <p>payout = userStake + (grossProfit − fee)</p>
        </div>
        <ul className="list-disc space-y-1.5 pl-5 text-[15px] text-[#A5B4C8]">
          <li>
            Minimum bet: <span className="font-mono font-semibold text-[#F3F6F9]">5 USDC</span> (or <span className="font-mono font-semibold text-[#F3F6F9]">50 $KYRO</span> on token-only pools).
          </li>
          <li>
            Minimum liquidity per side: <span className="font-mono font-semibold text-[#F3F6F9]">50 USDC</span> (or <span className="font-mono font-semibold text-[#F3F6F9]">500 $KYRO</span>). One-sided or underfunded pools auto-cancel at lock with <span className="font-mono font-semibold text-[#F3F6F9]">0%</span> fee and full refunds.
          </li>
          <li>
            If the protocol is paused by emergency <code className="font-mono text-[13px] text-[#F3F6F9]">PAUSER_ROLE</code>, only new bets stop — winner claims, refunds, and token unlocks remain permanently unblocked.
          </li>
        </ul>
        <div className="flex flex-wrap gap-4 border-t border-[rgba(255,255,255,0.08)] pt-3 text-xs font-medium text-[#A5B4C8]">
          <a
            href={`${REPO_BASE}/packages/contracts/src/EarningsPool.sol`}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex items-center gap-1 underline decoration-white/25 underline-offset-2 hover:text-[#F3F6F9]"
          >
            EarningsPool.sol
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
          <a
            href={`${REPO_BASE}/packages/contracts/test/KyroInvariants.t.sol`}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex items-center gap-1 underline decoration-white/25 underline-offset-2 hover:text-[#F3F6F9]"
          >
            KyroInvariants.t.sol (solvency tests)
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </section>

      {/* Section 2: Fees & Discounts */}
      <section id="fees" className="kyro-card scroll-mt-24 space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-xl font-bold text-[#F3F6F9]">
            <TrendingUp className="h-5 w-5 text-[#A5B4C8]" aria-hidden="true" />
            Protocol fees &amp; tier discounts
          </h2>
          <span className="font-mono text-xs text-[#8A9AB0]">
            Reviewed {RULES_REVIEWED_AT}
          </span>
        </div>
        <p className="text-[15px] leading-relaxed text-[#A5B4C8]">
          The default protocol fee is <span className="font-mono font-semibold text-[#F3F6F9]">2.50%</span> (<code className="font-mono text-[13px] text-[#F3F6F9]">250 bps</code>) charged only on winning profit (never on principal or refunds). An immutable hard cap of <span className="font-mono font-semibold text-[#F3F6F9]">3.00%</span> (<code className="font-mono text-[13px] text-[#F3F6F9]">300 bps</code>) is enforced directly in Solidity.
        </p>
        <div className="table-wrapper" tabIndex={0} role="region" aria-label="Fee discounts by tier">
          <table
            style={
              {
                "--label-2": '"Volume"',
                "--label-3": '"Fee discount"',
                "--label-4": '"Effective fee (at 2.50%)"',
              } as React.CSSProperties
            }
          >
            <thead>
              <tr>
                <th>Tier</th>
                <th>Lifetime USDC</th>
                <th>Fee discount</th>
                <th>Effective fee</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th>Scout</th>
                <td className="font-mono tabular-nums">$0</td>
                <td className="font-mono tabular-nums">0%</td>
                <td className="font-mono font-semibold tabular-nums">2.50%</td>
              </tr>
              <tr>
                <th>Runner</th>
                <td className="font-mono tabular-nums">$1,000</td>
                <td className="font-mono tabular-nums">10%</td>
                <td className="font-mono font-semibold tabular-nums">2.25%</td>
              </tr>
              <tr>
                <th>Operator</th>
                <td className="font-mono tabular-nums">$10,000</td>
                <td className="font-mono tabular-nums">20%</td>
                <td className="font-mono font-semibold tabular-nums">2.00%</td>
              </tr>
              <tr>
                <th>Apex</th>
                <td className="font-mono tabular-nums">$50,000</td>
                <td className="font-mono tabular-nums">30%</td>
                <td className="font-mono font-semibold tabular-nums">1.75%</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="text-[13px] text-[#8A9AB0]">
          Community-created markets share <span className="font-mono font-semibold text-[#F3F6F9]">20%</span> of the collected protocol fee with the market creator after clean settlement.
        </p>
        <div className="flex flex-wrap gap-4 border-t border-[rgba(255,255,255,0.08)] pt-3 text-xs font-medium text-[#A5B4C8]">
          <a
            href={`${REPO_BASE}/packages/contracts/src/PoolFactory.sol`}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex items-center gap-1 underline decoration-white/25 underline-offset-2 hover:text-[#F3F6F9]"
          >
            PoolFactory.sol (MAX_FEE_BPS = 300)
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
          <a
            href={`${REPO_BASE}/packages/contracts/src/TierRegistry.sol`}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex items-center gap-1 underline decoration-white/25 underline-offset-2 hover:text-[#F3F6F9]"
          >
            TierRegistry.sol
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </section>

      {/* Section 3: Bonuses */}
      <section id="bonuses" className="kyro-card scroll-mt-24 space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-xl font-bold text-[#F3F6F9]">
            <Sparkles className="h-5 w-5 text-[#7DD3FC]" aria-hidden="true" />
            $KYRO bonus back &amp; conviction multiplier
          </h2>
          <span className="font-mono text-xs text-[#8A9AB0]">
            Reviewed {RULES_REVIEWED_AT}
          </span>
        </div>
        <p className="text-[15px] leading-relaxed text-[#A5B4C8]">
          Winning bets earn an optional <span className="font-semibold text-[#F3F6F9]">5%–12%</span> bonus in <span className="font-mono text-[#F3F6F9]">$KYRO</span> based on net profit and your effective tier. Bonuses are paid from Treasury reserves, never from losing bettors&apos; principal.
        </p>
        <ul className="list-disc space-y-1.5 pl-5 text-[15px] text-[#A5B4C8]">
          <li>
            Instant claim: <span className="font-mono font-semibold text-[#F3F6F9]">5%</span> (Scout), <span className="font-mono font-semibold text-[#F3F6F9]">7%</span> (Runner), <span className="font-mono font-semibold text-[#F3F6F9]">10%</span> (Operator), <span className="font-mono font-semibold text-[#F3F6F9]">12%</span> (Apex).
          </li>
          <li>
            4-week bonus lock: doubles the base tier bonus (<span className="font-mono font-semibold text-[#F3F6F9]">2×</span> for 28 days) before claiming from Treasury.
          </li>
          <li>
            Conviction Lock: locking <span className="font-mono font-semibold text-[#F3F6F9]">$KYRO</span> for at least <span className="font-mono font-semibold text-[#F3F6F9]">7 days</span> adds a linear boost up to <span className="font-mono font-semibold text-[#F3F6F9]">+15%</span> at <span className="font-mono font-semibold text-[#F3F6F9]">10,000 $KYRO</span>.
          </li>
          <li>
            <span className="text-[#F4C46B]">Important caveat:</span> Bonus conversion rate (<code className="font-mono text-[13px] text-[#F3F6F9]">kyroPerUsdc</code>) and Treasury reserve sufficiency are admin-configurable and not guaranteed to match live market spot prices.
          </li>
        </ul>
        <div className="flex flex-wrap gap-4 border-t border-[rgba(255,255,255,0.08)] pt-3 text-xs font-medium text-[#A5B4C8]">
          <a
            href={`${REPO_BASE}/packages/contracts/src/RewardsManager.sol`}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex items-center gap-1 underline decoration-white/25 underline-offset-2 hover:text-[#F3F6F9]"
          >
            RewardsManager.sol
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
          <a
            href={`${REPO_BASE}/packages/contracts/src/ConvictionLock.sol`}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex items-center gap-1 underline decoration-white/25 underline-offset-2 hover:text-[#F3F6F9]"
          >
            ConvictionLock.sol
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </section>

      {/* Section 4: EPS Sources & Dispute Window */}
      <section id="eps-sources" className="kyro-card scroll-mt-24 space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-bold text-[#F3F6F9]">
            EPS resolution rules, data sources &amp; 24-hour dispute window
          </h2>
          <span className="font-mono text-xs text-[#8A9AB0]">
            Reviewed {RULES_REVIEWED_AT}
          </span>
        </div>
        <p className="text-[15px] leading-relaxed text-[#A5B4C8]">
          Markets lock <span className="font-mono font-semibold text-[#F3F6F9]">30 minutes</span> before the scheduled earnings report. Settlement follows a fixed binary rule: <strong className="font-semibold text-[#F3F6F9]">reported EPS strictly above consensus EPS = BEAT</strong>; equal to or below consensus = MISS.
        </p>
        <ul className="list-disc space-y-1.5 pl-5 text-[15px] text-[#A5B4C8]">
          <li>
            Once the resolver proposes an outcome with an evidence link, a <span className="font-mono font-semibold text-[#F3F6F9]">24-hour</span> dispute window opens.
          </li>
          <li>
            Anyone may challenge a proposed outcome by posting a refundable <span className="font-mono font-semibold text-[#F3F6F9]">250 USDC</span> bond. Upheld disputes refund the bond and correct the result; rejected disputes slash the bond to Treasury.
          </li>
          <li>
            If no result is finalized within <span className="font-mono font-semibold text-[#F3F6F9]">7 days</span> of the scheduled report, anyone can trigger cancellation for full <span className="font-mono font-semibold text-[#F3F6F9]">0%</span>-fee refunds.
          </li>
          <li>
            <span className="text-[#F4C46B]">Source status (Preview):</span> This preview displays curated/seeded consensus EPS timestamps for demonstration. Production oracle provider SLA, SEC Form 8-K automated fetcher, and resolver multisig signers are <span className="font-medium text-[#F4C46B]">to be confirmed before mainnet</span>.
          </li>
          <li>
            Pool Research history is fetched on demand from Finnhub or FMP when a server-only provider key is configured. Provider-plan public-display rights are not verified; the Research panel includes attribution and does not claim a licence. Optional AI thesis generation is disabled unless a server-only <code className="font-mono">KYRO_AI_API_KEY</code> is configured.
          </li>
        </ul>
        <div className="flex flex-wrap gap-4 border-t border-[rgba(255,255,255,0.08)] pt-3 text-xs font-medium text-[#A5B4C8]">
          <a
            href={`${REPO_BASE}/packages/contracts/src/ResolutionModule.sol`}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex items-center gap-1 underline decoration-white/25 underline-offset-2 hover:text-[#F3F6F9]"
          >
            ResolutionModule.sol
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
          <Link
            href="/trust#audits"
            className="underline decoration-white/25 underline-offset-2 hover:text-[#F3F6F9]"
          >
            View audit &amp; contract status
          </Link>
        </div>
      </section>
    </div>
  );
}
