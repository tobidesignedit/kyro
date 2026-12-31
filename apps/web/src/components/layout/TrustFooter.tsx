"use client";

import React from "react";
import Link from "next/link";
import { AlertCircle, ExternalLink, ShieldAlert } from "lucide-react";
import { KyroLogo } from "@/components/brand/KyroLogo";
import { SocialLinks } from "@/components/layout/SocialLinks";
import { RULES_REVIEWED_AT } from "@/lib/pools/format";
import { useKyroTheme, type ThemePreference } from "@/lib/theme";

const TRUST_LINKS = [
  { href: "/trust#terms", label: "Terms" },
  { href: "/trust#privacy", label: "Privacy" },
  { href: "/trust#risk", label: "Risk" },
  { href: "/trust#eligibility", label: "Eligibility" },
  { href: "/trust#audits", label: "Audits" },
  { href: "/trust#contracts", label: "Contracts" },
  { href: "/docs", label: "Docs" },
  { href: "/testers", label: "Testers" },
  { href: "/trust#contact", label: "Contact" },
] as const;

export interface TrustFooterProps {
  mode: "live" | "preview";
  chainId: number;
  contractsReady?: boolean;
}

export function TrustFooter({
  mode,
  chainId,
  contractsReady = false,
}: TrustFooterProps) {
  const { preference, setPreference } = useKyroTheme();
  const isLocal = mode === "live" && chainId === 31337;
  const isTestnet = chainId === 46630;
  const isMainnet = chainId === 4663;
  const networkSummary = isLocal
    ? "Local devnet (Anvil 31337) — NOT mainnet"
    : isTestnet
      ? contractsReady
        ? "Robinhood Chain Testnet (46630) — contracts live (NOT mainnet)"
        : "Robinhood Chain Testnet (46630) — contracts NOT yet deployed"
      : isMainnet
        ? contractsReady
          ? "Robinhood Chain Mainnet (4663)"
          : "Robinhood Chain Mainnet (4663) — contracts NOT yet deployed"
        : `Chain ${chainId} — contracts NOT yet deployed`;

  const fundsSummary = isLocal
    ? "Local test tokens only — no real money or production assets"
    : isMainnet && contractsReady
      ? "Mainnet assets — trade only what you can afford to lose"
      : contractsReady
        ? "Testnet tokens only — no real money at risk"
        : "No contracts deployed on this network yet — real-money trading is NOT active";

  return (
    <footer className="border-t border-[rgba(255,255,255,0.08)] bg-[#080A0D] pb-20 md:pb-0">
      <div className="mx-auto max-w-[1280px] space-y-6 px-4 py-8 md:px-6 lg:px-8">
        {/* Transparent Preview Status Strip */}
        <section
          aria-label="Current preview and security status"
          className="rounded-[14px] border border-[rgba(240,178,74,0.30)] bg-[#11161D] p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <ShieldAlert
                className="mt-0.5 h-5 w-5 shrink-0 text-[#F4C46B]"
                aria-hidden="true"
              />
              <div>
                <h2 className="text-[15px] font-semibold text-[#F3F6F9]">
                  Preview status &amp; disclosures
                </h2>
                <p className="mt-0.5 text-xs text-[#8A9AB0]">
                  Reviewed <span className="font-mono text-[#A5B4C8]">{RULES_REVIEWED_AT}</span>{" "}
                  · Unconfirmed legal, audit, and live deployment details are marked as placeholders.
                </p>
              </div>
            </div>
            <Link
              href="/trust#status"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3.5 text-xs font-semibold text-[#F3F6F9] hover:bg-[#1B222C]"
            >
              <span>Full status page</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-[rgba(255,255,255,0.08)] pt-4 sm:grid-cols-3">
            <div className="rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#0F1318] p-3">
              <dt className="text-xs font-semibold uppercase tracking-[0.04em] text-[#8A9AB0]">
                Network
              </dt>
              <dd className="mt-1 text-[13px] font-medium leading-snug text-[#F3F6F9]">
                {networkSummary}
              </dd>
            </div>
            <div className="rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#0F1318] p-3">
              <dt className="text-xs font-semibold uppercase tracking-[0.04em] text-[#8A9AB0]">
                Audit status
              </dt>
              <dd className="mt-1 text-[13px] font-medium leading-snug text-[#F4C46B]">
                Unaudited — automated tests only. Third-party security audit: placeholder / to be confirmed.
              </dd>
            </div>
            <div className="rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#0F1318] p-3">
              <dt className="text-xs font-semibold uppercase tracking-[0.04em] text-[#8A9AB0]">
                Funds
              </dt>
              <dd className="mt-1 text-[13px] font-medium leading-snug text-[#F3F6F9]">
                {fundsSummary}
              </dd>
            </div>
          </dl>
        </section>

        {/* Brand + 8 Trust Links */}
        <div className="flex flex-col justify-between gap-6 border-t border-[rgba(255,255,255,0.08)] pt-6 lg:flex-row lg:items-center">
          <div className="space-y-1.5">
            <KyroLogo variant="full" size="sm" />
            <p className="max-w-md text-[13px] leading-relaxed text-[#A5B4C8]">
              On-chain parimutuel earnings prediction market built for Robinhood Chain. Legal entity, licensing, and regional eligibility terms are placeholders pending confirmation before mainnet launch.
            </p>
          </div>

          <nav aria-label="Trust and legal" className="grid grid-cols-2 gap-x-6 gap-y-1 sm:flex sm:flex-wrap sm:items-center sm:gap-x-1 sm:gap-y-1">
            {TRUST_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="inline-flex min-h-[44px] items-center rounded-[8px] px-2 text-sm font-medium text-[#A5B4C8] transition-colors hover:bg-[#151B22] hover:text-[#F3F6F9]"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-[#8A9AB0]">
          <p className="inline-flex items-center gap-1.5">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              Prediction markets involve risk of total stake loss. Do not deposit real funds into unaudited preview software.
            </span>
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <SocialLinks />
            <div
              role="group"
              aria-label="Appearance"
              className="inline-flex items-center gap-1 rounded-[10px] border p-1"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-elevated)",
              }}
            >
              {(["auto", "light", "dark"] as const satisfies readonly ThemePreference[]).map(
                (option) => {
                  const active = preference === option;
                  const label =
                    option === "auto"
                      ? "Auto"
                      : option === "light"
                        ? "Light"
                        : "Dark";
                  return (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={active}
                      aria-label={`Theme: ${label}`}
                      onClick={() => setPreference(option)}
                      className="min-h-[36px] rounded-[7px] px-2.5 text-xs font-semibold transition-colors"
                      style={{
                        backgroundColor: active ? "var(--bg-card)" : "transparent",
                        color: active ? "var(--text-primary)" : "var(--text-secondary)",
                      }}
                    >
                      {label}
                    </button>
                  );
                }
              )}
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
