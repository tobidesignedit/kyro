import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BONUS_LOCK_BOOST_BPS,
  CONVICTION_CAP_BPS,
  CONVICTION_FULL_STAKE_KYRO,
  DEFAULT_KYRO_PER_USDC_WEI,
  KYRO_UNIT,
  PROTOCOL_FEE_BPS,
  TIER_BY_ID,
  USDC_UNIT,
} from "./constants";
import {
  calculateBonusKyro,
  calculateConvictionMultiplierBps,
  calculateEffectiveFeeBps,
  calculateParimutuelReturn,
  estimatePayoutPerUnit,
  formatAddress,
  formatCountdown,
  formatKyro,
  formatUsdc,
  getBeatSharePct,
  getEarnedTierFromVolume,
  getEffectiveTier,
} from "./math";

describe("calculateEffectiveFeeBps", () => {
  it("applies 0%, 10%, 20%, and 30% tier fee discounts on 250 bps", () => {
    assert.equal(calculateEffectiveFeeBps(PROTOCOL_FEE_BPS, TIER_BY_ID[1].feeDiscountBps), 250);
    assert.equal(calculateEffectiveFeeBps(PROTOCOL_FEE_BPS, TIER_BY_ID[2].feeDiscountBps), 225);
    assert.equal(calculateEffectiveFeeBps(PROTOCOL_FEE_BPS, TIER_BY_ID[3].feeDiscountBps), 200);
    assert.equal(calculateEffectiveFeeBps(PROTOCOL_FEE_BPS, TIER_BY_ID[4].feeDiscountBps), 175);
  });

  it("clamps discount to [0, 10000] and floors negative base fee", () => {
    assert.equal(calculateEffectiveFeeBps(250, -500), 250);
    assert.equal(calculateEffectiveFeeBps(250, 15_000), 0);
    assert.equal(calculateEffectiveFeeBps(-100, 1_000), 0);
  });
});

describe("calculateParimutuelReturn", () => {
  it("handles zero stake or zero winningTotal without dividing by zero", () => {
    const zeroWin = calculateParimutuelReturn(100n * USDC_UNIT, 0n, 500n * USDC_UNIT, 250);
    assert.deepEqual(zeroWin, {
      payout: 0n,
      grossProfit: 0n,
      fee: 0n,
      netProfit: 0n,
      boost: 0n,
    });

    const zeroStake = calculateParimutuelReturn(0n, 500n * USDC_UNIT, 500n * USDC_UNIT, 250);
    assert.equal(zeroStake.payout, 0n);
  });

  it("handles one-sided pool (zero losingTotal) with zero fee and full stake return", () => {
    const res = calculateParimutuelReturn(250n * USDC_UNIT, 1_000n * USDC_UNIT, 0n, 250);
    assert.equal(res.grossProfit, 0n);
    assert.equal(res.fee, 0n);
    assert.equal(res.netProfit, 0n);
    assert.equal(res.payout, 250n * USDC_UNIT);
  });

  it("computes exact payout across 0/10/20/30% discounts on profit only", () => {
    const stake = 100n * USDC_UNIT;
    const winTotal = 500n * USDC_UNIT;
    const loseTotal = 1_000n * USDC_UNIT; // grossProfit = 200 USDC

    const scout = calculateParimutuelReturn(stake, winTotal, loseTotal, 250);
    assert.equal(scout.grossProfit, 200n * USDC_UNIT);
    assert.equal(scout.fee, 5n * USDC_UNIT); // 2.50% of 200
    assert.equal(scout.netProfit, 195n * USDC_UNIT);
    assert.equal(scout.payout, 295n * USDC_UNIT);

    const runner = calculateParimutuelReturn(stake, winTotal, loseTotal, 225);
    assert.equal(runner.fee, 4_500_000n); // $4.50
    assert.equal(runner.payout, 295_500_000n);

    const operator = calculateParimutuelReturn(stake, winTotal, loseTotal, 200);
    assert.equal(operator.fee, 4n * USDC_UNIT); // $4.00
    assert.equal(operator.payout, 296n * USDC_UNIT);

    const apex = calculateParimutuelReturn(stake, winTotal, loseTotal, 175);
    assert.equal(apex.fee, 3_500_000n); // $3.50
    assert.equal(apex.payout, 296_500_000n);
  });

  it("adds pro-rata boosted prize pool on TokenPool payouts", () => {
    const stake = 100n * KYRO_UNIT;
    const winTotal = 400n * KYRO_UNIT;
    const loseTotal = 400n * KYRO_UNIT;
    const boostPool = 200n * KYRO_UNIT; // 25% share = 50 KYRO

    const res = calculateParimutuelReturn(stake, winTotal, loseTotal, 250, boostPool);
    assert.equal(res.grossProfit, 100n * KYRO_UNIT);
    assert.equal(res.fee, 2_500_000_000_000_000_000n); // 2.5 KYRO
    assert.equal(res.boost, 50n * KYRO_UNIT);
    assert.equal(res.payout, 247_500_000_000_000_000_000n);
  });
});

describe("estimatePayoutPerUnit", () => {
  it("returns 1.0 when pool is completely empty or one-sided on chosen side", () => {
    assert.equal(estimatePayoutPerUnit(true, 0, 0, 250, 0), 1);
    assert.equal(estimatePayoutPerUnit(true, 500, 0, 250, 0), 1);
    assert.equal(estimatePayoutPerUnit(false, 0, 500, 250, 0), 1);
  });

  it("gives higher payout per unit for higher tier discounts", () => {
    const scout = estimatePayoutPerUnit(true, 10_000, 10_000, 250, 0);
    const apex = estimatePayoutPerUnit(true, 10_000, 10_000, 250, 3_000);
    assert.ok(scout > 1.97 && scout < 1.98);
    assert.ok(apex > scout);
  });

  it("handles imbalanced pools accurately", () => {
    const underdog = estimatePayoutPerUnit(false, 900, 99, 250, 0);
    // winningTotal = 100, losingTotal = 900 => gross profit 9.0, fee 0.225 => payout 9.775
    assert.equal(underdog, 9.775);
  });
});

describe("calculateConvictionMultiplierBps", () => {
  const fullStake = BigInt(CONVICTION_FULL_STAKE_KYRO) * KYRO_UNIT;

  it("returns 0 when no KYRO is locked or inputs are non-positive", () => {
    assert.equal(calculateConvictionMultiplierBps(0n, CONVICTION_CAP_BPS, fullStake), 0);
    assert.equal(calculateConvictionMultiplierBps(-10n, CONVICTION_CAP_BPS, fullStake), 0);
    assert.equal(calculateConvictionMultiplierBps(100n, 0, fullStake), 0);
    assert.equal(calculateConvictionMultiplierBps(100n, CONVICTION_CAP_BPS, 0n), 0);
  });

  it("scales linearly up to 10,000 KYRO and caps at 1500 bps (+15%)", () => {
    assert.equal(
      calculateConvictionMultiplierBps(2_500n * KYRO_UNIT, CONVICTION_CAP_BPS, fullStake),
      375
    );
    assert.equal(
      calculateConvictionMultiplierBps(5_000n * KYRO_UNIT, CONVICTION_CAP_BPS, fullStake),
      750
    );
    assert.equal(
      calculateConvictionMultiplierBps(10_000n * KYRO_UNIT, CONVICTION_CAP_BPS, fullStake),
      1_500
    );
    assert.equal(
      calculateConvictionMultiplierBps(50_000n * KYRO_UNIT, CONVICTION_CAP_BPS, fullStake),
      1_500
    );
  });

  it("hard-caps even if caller supplies maxBps above 1500", () => {
    assert.equal(calculateConvictionMultiplierBps(fullStake, 3_000, fullStake), 1_500);
  });
});

describe("calculateBonusKyro", () => {
  it("returns zeros on non-positive net profit (e.g. refunds)", () => {
    const res = calculateBonusKyro(0n, 1_200, 1_500, true);
    assert.equal(res.totalBonusKyro, 0n);
    assert.equal(res.lockBoostApplied, false);
  });

  it("applies 2x boost ONLY to base tier bonus on 4-week lock, not conviction bonus", () => {
    // 100 USDC net profit * 10 KYRO/USDC = 1,000 profitKyro
    const netProfit = 100n * USDC_UNIT;
    const instant = calculateBonusKyro(
      netProfit,
      1_000, // Operator 10% => 100 KYRO base
      1_500, // Max conviction 15% => 150 KYRO conviction
      false,
      DEFAULT_KYRO_PER_USDC_WEI,
      BONUS_LOCK_BOOST_BPS
    );
    assert.equal(instant.profitKyro, 1_000n * KYRO_UNIT);
    assert.equal(instant.baseBonusKyro, 100n * KYRO_UNIT);
    assert.equal(instant.effectiveBaseBonusKyro, 100n * KYRO_UNIT);
    assert.equal(instant.convictionBonusKyro, 150n * KYRO_UNIT);
    assert.equal(instant.totalBonusKyro, 250n * KYRO_UNIT);

    const locked = calculateBonusKyro(
      netProfit,
      1_000, // Operator 10% * 2 = 200 KYRO base
      1_500, // Conviction stays 150 KYRO
      true,
      DEFAULT_KYRO_PER_USDC_WEI,
      BONUS_LOCK_BOOST_BPS
    );
    assert.equal(locked.baseBonusKyro, 100n * KYRO_UNIT);
    assert.equal(locked.effectiveBaseBonusKyro, 200n * KYRO_UNIT);
    assert.equal(locked.convictionBonusKyro, 150n * KYRO_UNIT);
    assert.equal(locked.totalBonusKyro, 350n * KYRO_UNIT);
    assert.equal(locked.lockBoostApplied, true);
  });
});

describe("tier resolution", () => {
  it("maps cumulative wager volume to earned tiers across both number and bigint", () => {
    assert.equal(getEarnedTierFromVolume(0), 1);
    assert.equal(getEarnedTierFromVolume(999.99), 1);
    assert.equal(getEarnedTierFromVolume(1_000), 2);
    assert.equal(getEarnedTierFromVolume(9_999.99), 2);
    assert.equal(getEarnedTierFromVolume(10_000), 3);
    assert.equal(getEarnedTierFromVolume(49_999), 3);
    assert.equal(getEarnedTierFromVolume(50_000), 4);
    assert.equal(getEarnedTierFromVolume(1_000_000), 4);

    assert.equal(getEarnedTierFromVolume(999_999_999n), 1);
    assert.equal(getEarnedTierFromVolume(1_000n * USDC_UNIT), 2);
    assert.equal(getEarnedTierFromVolume(10_000n * USDC_UNIT), 3);
    assert.equal(getEarnedTierFromVolume(50_000n * USDC_UNIT), 4);
  });

  it("handles granted tier precedence, permanent grants, non-downgrade, and expiry", () => {
    const now = 1_750_000_000;

    // Grant elevates Scout -> Operator (permanent expiresAt = 0)
    assert.deepEqual(getEffectiveTier(1, 3, 0, now), {
      tier: 3,
      isGranted: true,
      grantActive: true,
    });

    // Grant with future expiry elevates Runner -> Apex
    assert.deepEqual(getEffectiveTier(2, 4, now + 3_600, now), {
      tier: 4,
      isGranted: true,
      grantActive: true,
    });

    // Expired grant reverts cleanly to earned tier
    assert.deepEqual(getEffectiveTier(2, 4, now, now), {
      tier: 2,
      isGranted: false,
      grantActive: false,
    });
    assert.deepEqual(getEffectiveTier(2, 4, now - 10, now), {
      tier: 2,
      isGranted: false,
      grantActive: false,
    });

    // Grant NEVER lowers earned tier
    assert.deepEqual(getEffectiveTier(4, 2, 0, now), {
      tier: 4,
      isGranted: false,
      grantActive: true,
    });

    // Earned tier matching granted tier is not marked as team-granted
    assert.deepEqual(getEffectiveTier(3, 3, 0, now), {
      tier: 3,
      isGranted: false,
      grantActive: true,
    });
  });
});

describe("formatting helpers", () => {
  it("formats USDC, KYRO, addresses, countdowns, and beat share percentages", () => {
    assert.equal(formatUsdc(1_234.5), "$1,234.50");
    assert.equal(formatUsdc(1_234_560_000n), "$1,234.56");
    assert.equal(formatUsdc(1_500, { symbol: false }), "1,500.00");

    assert.equal(formatKyro(25_000n * KYRO_UNIT), "25,000 KYRO");
    assert.equal(formatKyro(125.5), "125.5 KYRO");

    assert.equal(
      formatAddress("0x71C9A2E1B4D80F6532A100000000000000003A9F"),
      "0x71C9...3A9F"
    );

    const now = 1_000_000;
    assert.equal(formatCountdown(now - 1, now), "Ended");
    assert.equal(formatCountdown(now + 125, now), "02m 05s");
    assert.equal(formatCountdown(now + 3 * 3600 + 12 * 60 + 8, now), "03h 12m 08s");
    assert.equal(formatCountdown(now + 2 * 86400 + 5 * 3600 + 12 * 60, now), "2d 05h 12m");

    assert.equal(getBeatSharePct(0, 0), 50);
    assert.equal(getBeatSharePct(625, 375), 62.5);
    assert.equal(getBeatSharePct(750n * USDC_UNIT, 250n * USDC_UNIT), 75);
  });
});
