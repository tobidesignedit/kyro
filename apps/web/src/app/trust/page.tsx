import React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ExternalLink,
  FileCode2,
  Mail,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { RULES_REVIEWED_AT } from "@/lib/pools/format";
import { DEFAULT_CHAIN_ID } from "@kyro/shared";
import { resolveDeploymentAddresses } from "@/lib/web3/deployments";

const REPO_URL = "https://github.com/tobidesignedit/kyro";

const SECTIONS = [
  { id: "status", label: "Preview status" },
  { id: "audits", label: "Audits" },
  { id: "contracts", label: "Contracts" },
  { id: "risk", label: "Risk disclosure" },
  { id: "terms", label: "Terms" },
  { id: "privacy", label: "Privacy" },
  { id: "eligibility", label: "Eligibility" },
  { id: "contact", label: "Contact" },
] as const;

export default function TrustPage() {
  const chainId = Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? DEFAULT_CHAIN_ID);
  const poolFactoryAddress =
    chainId === 46630
      ? resolveDeploymentAddresses(chainId)?.poolFactory ?? null
      : null;
  return (
    <div className="mx-auto max-w-4xl space-y-8 py-2">
      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="kyro-chip border-[rgba(240,178,74,0.36)] bg-[rgba(240,178,74,0.12)] text-[#F4C46B]">
            <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
            Unaudited Preview
          </span>
          <span className="kyro-chip font-mono tabular-nums">
            Reviewed {RULES_REVIEWED_AT}
          </span>
        </div>
        <h1 className="text-[28px] font-bold leading-tight tracking-[-0.02em] text-[#F3F6F9] sm:text-[34px]">
          Trust, Preview Status &amp; Legal Placeholders
        </h1>
        <p className="max-w-3xl text-[15px] leading-relaxed text-[#A5B4C8]">
          Transparent disclosure of what is verified today versus what remains a placeholder pending third-party audit, legal counsel review, and mainnet deployment.
        </p>
      </header>

      <nav aria-label="Trust sections" className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-[rgba(255,255,255,0.08)] pb-3">
        {SECTIONS.map((s) => (
          <a
            key={s.id}
            href={`#${s.id}`}
            className="inline-flex min-h-[44px] items-center text-sm font-semibold text-[#A5B4C8] transition-colors hover:text-[#F3F6F9] hover:underline hover:underline-offset-4"
          >
            {s.label}
          </a>
        ))}
      </nav>

      {/* Status */}
      <section id="status" className="kyro-card scroll-mt-24 space-y-4 p-6">
        <h2 className="text-xl font-bold text-[#F3F6F9]">
          Current preview status
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.04em] text-[#8A9AB0]">
              Network
            </p>
            <p className="mt-1.5 text-[15px] font-semibold text-[#F3F6F9]">
              Robinhood Chain Testnet
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#A5B4C8]">
              Contracts are deployed on Robinhood Chain Testnet (<code className="font-mono text-[12px] text-[#F3F6F9]">46630</code>) only. Robinhood Chain Mainnet (<code className="font-mono text-[12px] text-[#F3F6F9]">4663</code>) is not deployed. A testnet pool is live; see <code className="font-mono text-[12px] text-[#F3F6F9]">/api/health</code> for current status.
            </p>
          </div>
          <div className="rounded-[10px] border border-[rgba(240,178,74,0.34)] bg-[rgba(240,178,74,0.08)] p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.04em] text-[#8A9AB0]">
              Audit status
            </p>
            <p className="mt-1.5 text-[15px] font-semibold text-[#F4C46B]">
              Unaudited
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#A5B4C8]">
              Automated Foundry tests and internal review only. External audit firm &amp; report: placeholder / TBD.
            </p>
          </div>
          <div className="rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.04em] text-[#8A9AB0]">
              Funds
            </p>
            <p className="mt-1.5 text-[15px] font-semibold text-[#F3F6F9]">
              Testnet tokens only · no real money
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#A5B4C8]">
              Any deposits or positions are on the unaudited testnet and use test tokens only. Mainnet and real-money markets are not available.
            </p>
          </div>
        </div>
      </section>

      {/* Audits */}
      <section id="audits" className="kyro-card scroll-mt-24 space-y-3 p-6">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-[#F4C46B]" aria-hidden="true" />
          <h2 className="text-xl font-bold text-[#F3F6F9]">Audits</h2>
        </div>
        <p className="text-[15px] leading-relaxed text-[#A5B4C8]">
          <strong className="font-semibold text-[#F4C46B]">Status: Unaudited (placeholder / to be confirmed).</strong>{" "}
          No independent third-party smart contract audit has been completed or published yet.
        </p>
        <p className="text-[14px] leading-relaxed text-[#A5B4C8]">
          Verified automated checks currently in the repository:
        </p>
        <ul className="list-disc space-y-1.5 pl-5 text-[14px] text-[#A5B4C8]">
          <li>Foundry unit/lifecycle tests (<code className="font-mono text-[13px] text-[#F3F6F9]">KyroProtocol.t.sol</code>): 15 tests passing as of {RULES_REVIEWED_AT}.</li>
          <li>Foundry stateful invariants (<code className="font-mono text-[13px] text-[#F3F6F9]">KyroInvariants.t.sol</code>): 3 invariants (solvency, 3% fee cap, soulbound badges).</li>
          <li>Shared math unit tests (<code className="font-mono text-[13px] text-[#F3F6F9]">packages/shared/src/math.test.ts</code>): 17 tests passing.</li>
        </ul>
      </section>

      {/* Contracts */}
      <section id="contracts" className="kyro-card scroll-mt-24 space-y-3 p-6">
        <div className="flex items-center gap-2">
          <FileCode2 className="h-5 w-5 text-[#A5B4C8]" aria-hidden="true" />
          <h2 className="text-xl font-bold text-[#F3F6F9]">Contracts</h2>
        </div>
        <p className="text-[15px] leading-relaxed text-[#A5B4C8]">
          Source code for all 12 core contracts (
          <code className="font-mono text-[13px] text-[#F3F6F9]">KyroToken</code>,{" "}
          <code className="font-mono text-[13px] text-[#F3F6F9]">KyroTimelock</code>,{" "}
          <code className="font-mono text-[13px] text-[#F3F6F9]">KyroGovernor</code>,{" "}
          <code className="font-mono text-[13px] text-[#F3F6F9]">Treasury</code>,{" "}
          <code className="font-mono text-[13px] text-[#F3F6F9]">TierBadge</code>,{" "}
          <code className="font-mono text-[13px] text-[#F3F6F9]">TierRegistry</code>,{" "}
          <code className="font-mono text-[13px] text-[#F3F6F9]">ConvictionLock</code>,{" "}
          <code className="font-mono text-[13px] text-[#F3F6F9]">RewardsManager</code>,{" "}
          <code className="font-mono text-[13px] text-[#F3F6F9]">PoolFactory</code>,{" "}
          <code className="font-mono text-[13px] text-[#F3F6F9]">EarningsPool</code>,{" "}
          <code className="font-mono text-[13px] text-[#F3F6F9]">TokenPool</code>,{" "}
          <code className="font-mono text-[13px] text-[#F3F6F9]">ResolutionModule</code>,{" "}
          <code className="font-mono text-[13px] text-[#F3F6F9]">EntryRouter</code>
          ) is public on GitHub:
        </p>
        <a
          href={`${REPO_URL}/tree/main/packages/contracts/src`}
          target="_blank"
          rel="noreferrer noopener"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-4 text-sm font-semibold text-[#F3F6F9] hover:bg-[#1B222C]"
        >
          <span>View Solidity source on GitHub</span>
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
        </a>
        <div className="rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#11161D] p-4 text-[14px] text-[#A5B4C8]">
          <p>
            <strong className="text-[#F3F6F9]">Robinhood Chain Testnet (<code className="font-mono text-[13px]">46630</code>):</strong>{" "}
            <span className="text-[#5CE08B]">Deployed on Robinhood Chain Testnet only.</span>
          </p>
          <p className="mt-1">
            <strong className="text-[#F3F6F9]">Robinhood Chain Mainnet (<code className="font-mono text-[13px]">4663</code>):</strong>{" "}
            <span className="text-[#F4C46B]">Not deployed.</span>
          </p>
        </div>
        {poolFactoryAddress ? (
          <p className="break-all text-xs text-[#A5B4C8]">
            Configured pool factory:{" "}
            <a
              href={`https://explorer.testnet.chain.robinhood.com/address/${poolFactoryAddress}`}
              target="_blank"
              rel="noreferrer noopener"
              className="font-mono underline underline-offset-2"
            >
              {poolFactoryAddress}
            </a>
          </p>
        ) : null}
      </section>

      {/* Risk */}
      <section id="risk" className="kyro-card scroll-mt-24 space-y-3 p-6">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-[#F4C46B]" aria-hidden="true" />
          <h2 className="text-xl font-bold text-[#F3F6F9]">Risk disclosure</h2>
        </div>
        <p className="text-[15px] leading-relaxed text-[#A5B4C8]">
          On-chain prediction markets carry significant risk, including total loss of staked tokens, smart contract vulnerabilities, oracle/data feed inaccuracies, dispute resolution errors, and extreme token volatility. Nothing on this site constitutes financial, investment, or legal advice.
        </p>
      </section>

      {/* Legal Placeholders */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section id="terms" className="kyro-card scroll-mt-24 space-y-2 p-6">
          <h2 className="text-lg font-bold text-[#F3F6F9]">Terms of service</h2>
          <p className="text-[14px] leading-relaxed text-[#A5B4C8]">
            <span className="font-semibold text-[#F4C46B]">Placeholder / to be confirmed:</span>{" "}
            Final Terms of Service, operating entity name, governing law, and binding dispute terms have not yet been published by legal counsel.
          </p>
        </section>

        <section id="privacy" className="kyro-card scroll-mt-24 space-y-2 p-6">
          <h2 className="text-lg font-bold text-[#F3F6F9]">Privacy policy</h2>
          <p className="text-[14px] leading-relaxed text-[#A5B4C8]">
            <span className="font-semibold text-[#F4C46B]">Placeholder / to be confirmed:</span>{" "}
            Final data retention, analytics, and embedded-wallet auth provider privacy disclosures will be published prior to production launch.
          </p>
        </section>

        <section id="eligibility" className="kyro-card scroll-mt-24 space-y-2 p-6">
          <h2 className="text-lg font-bold text-[#F3F6F9]">Eligibility &amp; jurisdictions</h2>
          <p className="text-[14px] leading-relaxed text-[#A5B4C8]">
            <span className="font-semibold text-[#F4C46B]">Placeholder / to be confirmed:</span>{" "}
            Geographic restrictions, age requirements, sanctions screening, and regulatory eligibility rules are pending legal review before real-funds launch.
          </p>
        </section>

        <section id="contact" className="kyro-card scroll-mt-24 space-y-2 p-6">
          <div className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-[#A5B4C8]" aria-hidden="true" />
            <h2 className="text-lg font-bold text-[#F3F6F9]">Contact</h2>
          </div>
          <p className="text-[14px] leading-relaxed text-[#A5B4C8]">
            <span className="font-semibold text-[#F4C46B]">Support &amp; security email: placeholder / to be confirmed.</span>{" "}
            For code review or public issues during preview, use the GitHub repository:
          </p>
          <a
            href={`${REPO_URL}/issues`}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[#F3F6F9] underline decoration-white/30 underline-offset-2 hover:text-white"
          >
            <span>github.com/tobidesignedit/kyro/issues</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </section>
      </div>

      <p className="text-xs text-[#8A9AB0]">
        Looking for pool mechanics and fee formulas?{" "}
        <Link href="/docs" className="font-medium text-[#A5B4C8] underline underline-offset-2 hover:text-[#F3F6F9]">
          Read Protocol Docs &amp; Rules
        </Link>
        .
      </p>
    </div>
  );
}
