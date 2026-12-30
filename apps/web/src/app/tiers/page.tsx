"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Calculator, Check, Minus, ShieldCheck } from "lucide-react";
import {
  CONVICTION_CAP_BPS,
  CONVICTION_FULL_STAKE_KYRO,
  PROTOCOL_FEE_BPS,
  TIERS,
  calculateBonusKyro,
  calculateConvictionMultiplierBps,
  calculateEffectiveFeeBps,
  formatKyro,
  formatUsdc,
} from "@kyro/shared";
import { useKyroAuth } from "@/lib/web3/auth-context";
import { TierBadgeIcon } from "@/components/brand/TierBadgeIcon";

export default function TiersPage() {
  const { tierProfile, isConnected } = useKyroAuth();

  const [monthlyVolume, setMonthlyVolume] = useState(10000);
  const [winRatePct, setWinRatePct] = useState(60);
  const [avgMultiplier, setAvgMultiplier] = useState(1.9);
  const [convictionStake, setConvictionStake] = useState(5000);

  const effectiveTier = tierProfile?.effectiveTier ?? 1;

  const convictionBps = useMemo(() => {
    const safeStake = Math.max(0, Math.round(convictionStake));
    return calculateConvictionMultiplierBps(
      BigInt(safeStake) * 10n ** 18n,
      CONVICTION_CAP_BPS,
      BigInt(CONVICTION_FULL_STAKE_KYRO) * 10n ** 18n
    );
  }, [convictionStake]);

  const calcRows = useMemo(() => {
    const winningStake = monthlyVolume * (Math.max(0, Math.min(100, winRatePct)) / 100);
    const grossProfit = winningStake * Math.max(0.05, avgMultiplier - 1);
    const baseFee = (grossProfit * PROTOCOL_FEE_BPS) / 10_000;

    return TIERS.map((tier) => {
      const effectiveFeeBps = calculateEffectiveFeeBps(PROTOCOL_FEE_BPS, tier.feeDiscountBps);
      const feePaid = (grossProfit * effectiveFeeBps) / 10_000;
      const feeSaved = baseFee - feePaid;
      const netProfit = grossProfit - feePaid;
      const netProfitMicro = BigInt(Math.max(0, Math.round(netProfit * 1_000_000)));

      const instantBonus = calculateBonusKyro(
        netProfitMicro,
        tier.bonusBackBps,
        convictionBps,
        false
      );
      const lockedBonus = calculateBonusKyro(
        netProfitMicro,
        tier.bonusBackBps,
        convictionBps,
        true
      );

      return {
        tier,
        effectiveFeeBps,
        feePaid,
        feeSaved,
        netProfit,
        instantBonusKyro: Number(instantBonus.totalBonusKyro) / 1e18,
        lockedBonusKyro: Number(lockedBonus.totalBonusKyro) / 1e18,
      };
    });
  }, [monthlyVolume, winRatePct, avgMultiplier, convictionBps]);

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#8A9AB0]">
            Loyalty & Perks Matrix
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-[-0.02em] text-[#F3F6F9] sm:text-3xl">
            kyro Tiers
          </h1>
          <p className="mt-1.5 text-sm text-[#A5B4C8]">
            Lower protocol fees, higher $KYRO bonus-back, bigger position caps, early access windows, and governance perks.
          </p>
        </div>

        <Link href="/pools" className="kyro-btn-primary shrink-0">
          Start Building Volume
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      {/* Comparison Matrix */}
      <section className="mt-6" aria-labelledby="matrix-heading">
        <h2 id="matrix-heading" className="sr-only">
          Tier comparison matrix
        </h2>
        <div className="table-wrapper" tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th scope="col">Perk</th>
                {TIERS.map((tier) => (
                  <th key={tier.id} scope="col">
                    <div className="flex items-center gap-2">
                      <TierBadgeIcon
                        tier={tier.id}
                        size={24}
                        isTeamGranted={Boolean(tierProfile?.isGranted && tier.id === effectiveTier)}
                      />
                      <span className={tier.id === effectiveTier ? "text-[#5CE08B]" : "text-[#F3F6F9]"}>
                        {tier.name}
                        {isConnected && tier.id === effectiveTier ? " (You)" : ""}
                      </span>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr
                style={
                  {
                    "--label-2": '"Scout"',
                    "--label-3": '"Runner"',
                    "--label-4": '"Operator"',
                    "--label-5": '"Apex"',
                  } as React.CSSProperties
                }
              >
                <th scope="row">Cumulative Volume</th>
                {TIERS.map((t) => (
                  <td key={t.id} className="font-mono font-medium tabular-nums">
                    {formatUsdc(t.thresholdUsdc, { decimals: 0 })}
                  </td>
                ))}
              </tr>

              <tr
                style={
                  {
                    "--label-2": '"Scout"',
                    "--label-3": '"Runner"',
                    "--label-4": '"Operator"',
                    "--label-5": '"Apex"',
                  } as React.CSSProperties
                }
              >
                <th scope="row">$KYRO Bonus Back</th>
                {TIERS.map((t) => (
                  <td key={t.id} className="font-mono font-semibold text-[#5CE08B] tabular-nums">
                    {(t.bonusBackBps / 100).toFixed(0)}%
                  </td>
                ))}
              </tr>

              <tr
                style={
                  {
                    "--label-2": '"Scout"',
                    "--label-3": '"Runner"',
                    "--label-4": '"Operator"',
                    "--label-5": '"Apex"',
                  } as React.CSSProperties
                }
              >
                <th scope="row">Fee Discount (Eff. Fee)</th>
                {TIERS.map((t) => {
                  const eff = (calculateEffectiveFeeBps(PROTOCOL_FEE_BPS, t.feeDiscountBps) / 100).toFixed(2);
                  return (
                    <td key={t.id} className="font-mono tabular-nums">
                      {(t.feeDiscountBps / 100).toFixed(0)}%{" "}
                      <span className="text-xs text-[#8A9AB0]">({eff}%)</span>
                    </td>
                  );
                })}
              </tr>

              <tr
                style={
                  {
                    "--label-2": '"Scout"',
                    "--label-3": '"Runner"',
                    "--label-4": '"Operator"',
                    "--label-5": '"Apex"',
                  } as React.CSSProperties
                }
              >
                <th scope="row">Max Bet Per Pool</th>
                {TIERS.map((t) => (
                  <td key={t.id} className="font-mono tabular-nums">
                    {formatUsdc(t.maxBetUsdc, { decimals: 0 })}
                  </td>
                ))}
              </tr>

              <tr
                style={
                  {
                    "--label-2": '"Scout"',
                    "--label-3": '"Runner"',
                    "--label-4": '"Operator"',
                    "--label-5": '"Apex"',
                  } as React.CSSProperties
                }
              >
                <th scope="row">Early Access</th>
                {TIERS.map((t) => (
                  <td key={t.id} className="font-mono tabular-nums">
                    {t.earlyAccessSeconds === 0 ? "No" : t.earlyAccessSeconds === 3600 ? "1 hour" : "24 hours"}
                  </td>
                ))}
              </tr>

              <tr
                style={
                  {
                    "--label-2": '"Scout"',
                    "--label-3": '"Runner"',
                    "--label-4": '"Operator"',
                    "--label-5": '"Apex"',
                  } as React.CSSProperties
                }
              >
                <th scope="row">Market Creation Bond</th>
                <td className="font-mono text-[#A5B4C8] tabular-nums">5,000 KYRO</td>
                <td className="font-mono text-[#A5B4C8] tabular-nums">5,000 KYRO</td>
                <td className="font-mono text-[#A5B4C8] tabular-nums">5,000 KYRO</td>
                <td className="font-mono font-semibold text-[#5CE08B] tabular-nums">2,500 KYRO (-50%)</td>
              </tr>

              <tr
                style={
                  {
                    "--label-2": '"Scout"',
                    "--label-3": '"Runner"',
                    "--label-4": '"Operator"',
                    "--label-5": '"Apex"',
                  } as React.CSSProperties
                }
              >
                <th scope="row">Suggest Tickers</th>
                <td><Minus className="h-4 w-4 text-[#8A9AB0]" aria-label="No" /></td>
                <td><Minus className="h-4 w-4 text-[#8A9AB0]" aria-label="No" /></td>
                <td><Check className="h-4 w-4 text-[#5CE08B]" aria-label="Yes" /></td>
                <td><Check className="h-4 w-4 text-[#5CE08B]" aria-label="Yes" /></td>
              </tr>

              <tr
                style={
                  {
                    "--label-2": '"Scout"',
                    "--label-3": '"Runner"',
                    "--label-4": '"Operator"',
                    "--label-5": '"Apex"',
                  } as React.CSSProperties
                }
              >
                <th scope="row">Leaderboard & Badge</th>
                <td className="text-xs text-[#A5B4C8]">Scout ERC-721</td>
                <td className="text-xs text-[#A5B4C8]">Runner ERC-721</td>
                <td className="text-xs text-[#F3F6F9]">Operator + Verified</td>
                <td className="text-xs text-[#F87171]">Apex Crest + Priority</td>
              </tr>

              <tr
                style={
                  {
                    "--label-2": '"Scout"',
                    "--label-3": '"Runner"',
                    "--label-4": '"Operator"',
                    "--label-5": '"Apex"',
                  } as React.CSSProperties
                }
              >
                <th scope="row">Community Channels</th>
                <td className="text-xs text-[#A5B4C8]">General</td>
                <td className="text-xs text-[#A5B4C8]">General + Signals</td>
                <td className="text-xs text-[#F3F6F9]">Operator Desk</td>
                <td className="text-xs text-[#5CE08B]">Apex Alpha + Team Calls</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Interactive Fee Savings & Bonus Calculator */}
      <section className="mt-10" aria-labelledby="calc-heading">
        <div className="mb-4 flex items-center gap-2">
          <Calculator className="h-5 w-5 text-[#5CE08B]" aria-hidden="true" />
          <h2 id="calc-heading" className="text-lg font-semibold tracking-[-0.01em] text-[#F3F6F9]">
            Fee Savings & $KYRO Bonus Calculator
          </h2>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="kyro-card space-y-5 p-5">
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <label htmlFor="calc-vol" className="font-semibold text-[#A5B4C8]">
                  Monthly Wagered Volume
                </label>
                <span className="font-mono font-semibold text-[#F3F6F9] tabular-nums">
                  {formatUsdc(monthlyVolume, { decimals: 0 })}
                </span>
              </div>
              <input
                id="calc-vol"
                type="range"
                min={1000}
                max={100000}
                step={1000}
                value={monthlyVolume}
                onChange={(e) => setMonthlyVolume(Number(e.target.value))}
                className="w-full accent-[#22B55B]"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <label htmlFor="calc-win" className="font-semibold text-[#A5B4C8]">
                  Win Rate
                </label>
                <span className="font-mono font-semibold text-[#F3F6F9] tabular-nums">
                  {winRatePct}%
                </span>
              </div>
              <input
                id="calc-win"
                type="range"
                min={10}
                max={95}
                step={1}
                value={winRatePct}
                onChange={(e) => setWinRatePct(Number(e.target.value))}
                className="w-full accent-[#22B55B]"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <label htmlFor="calc-mult" className="font-semibold text-[#A5B4C8]">
                  Avg Winning Payout Multiplier
                </label>
                <span className="font-mono font-semibold text-[#F3F6F9] tabular-nums">
                  {avgMultiplier.toFixed(2)}x
                </span>
              </div>
              <input
                id="calc-mult"
                type="range"
                min={1.2}
                max={3.5}
                step={0.05}
                value={avgMultiplier}
                onChange={(e) => setAvgMultiplier(Number(e.target.value))}
                className="w-full accent-[#22B55B]"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <label htmlFor="calc-lock" className="font-semibold text-[#A5B4C8]">
                  Conviction Lock ($KYRO)
                </label>
                <span className="font-mono font-semibold text-[#5CE08B] tabular-nums">
                  {formatKyro(convictionStake)} (+{(convictionBps / 100).toFixed(2)}%)
                </span>
              </div>
              <input
                id="calc-lock"
                type="range"
                min={0}
                max={15000}
                step={500}
                value={convictionStake}
                onChange={(e) => setConvictionStake(Number(e.target.value))}
                className="w-full accent-[#22B55B]"
              />
              <p className="mt-1 text-xs text-[#8A9AB0]">
                Linear boost up to +15.00% capped at 10,000 KYRO locked for 7+ days.
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:col-span-2">
            {calcRows.map((row) => {
              const isCurrent = row.tier.id === effectiveTier;
              return (
                <div
                  key={row.tier.id}
                  className={isCurrent ? "kyro-card-accent p-5" : "kyro-card p-5"}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <TierBadgeIcon tier={row.tier.id} size={24} />
                      <h3 className="text-base font-semibold text-[#F3F6F9]">
                        {row.tier.name}
                      </h3>
                    </div>
                    <span className="font-mono text-xs text-[#8A9AB0] tabular-nums">
                      {(row.effectiveFeeBps / 100).toFixed(2)}% fee
                    </span>
                  </div>

                  <dl className="mt-4 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <dt className="text-[#A5B4C8]">Est. winning fee paid</dt>
                      <dd className="font-mono text-[#F3F6F9] tabular-nums">
                        {formatUsdc(row.feePaid)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-[#A5B4C8]">Fee saved vs Scout</dt>
                      <dd className="font-mono font-semibold text-[#5CE08B] tabular-nums">
                        +{formatUsdc(row.feeSaved)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between border-t border-[rgba(255,255,255,0.08)] pt-2">
                      <dt className="text-[#A5B4C8]">Instant $KYRO bonus</dt>
                      <dd className="font-mono font-semibold text-[#F3F6F9] tabular-nums">
                        {formatKyro(row.instantBonusKyro)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-[#5CE08B]">4-week locked (2x base)</dt>
                      <dd className="font-mono font-semibold text-[#5CE08B] tabular-nums">
                        {formatKyro(row.lockedBonusKyro)}
                      </dd>
                    </div>
                  </dl>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Earned vs Team-Granted Explainer */}
      <section className="kyro-card mt-10 p-6" aria-labelledby="earned-vs-granted">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#5CE08B]" aria-hidden="true" />
          <div>
            <h2 id="earned-vs-granted" className="text-base font-semibold text-[#F3F6F9]">
              Earned Tiers vs Team-Granted Tiers
            </h2>
            <div className="mt-3 grid gap-4 text-sm text-[#A5B4C8] md:grid-cols-3">
              <div className="rounded-[10px] bg-[#151B22] p-4">
                <p className="font-semibold text-[#F3F6F9]">Earned tiers never drop</p>
                <p className="mt-1 text-xs leading-relaxed">
                  Once your lifetime wagered volume reaches a threshold ($1k, $10k, $50k), your earned tier is locked permanently on-chain.
                </p>
              </div>
              <div className="rounded-[10px] bg-[#151B22] p-4">
                <p className="font-semibold text-[#F3F6F9]">Refunds never downgrade you</p>
                <p className="mt-1 text-xs leading-relaxed">
                  Cancelled pool refunds subtract the refunded stake from volume counters, but `TierRegistry` never lowers your earned tier.
                </p>
              </div>
              <div className="rounded-[10px] bg-[#151B22] p-4">
                <p className="font-semibold text-[#F3F6F9]">Team grants carry a mark</p>
                <p className="mt-1 text-xs leading-relaxed">
                  Elevated tiers granted by the team display a compact <strong className="text-[#5CE08B]">Team</strong> pill tag, optional expiry date, and never reduce a higher earned tier.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
