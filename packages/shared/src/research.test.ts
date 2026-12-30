import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  classifyEpsOutcome,
  DEFAULT_TRADE_AMOUNT,
  formatTraderCount,
  normalizeLastFourQuarters,
  validateTradeAmount,
} from "./research";

describe("classifyEpsOutcome", () => {
  it("uses a strict greater-than rule and leaves missing data unclassified", () => {
    assert.equal(classifyEpsOutcome(1.01, 1), "Beat");
    assert.equal(classifyEpsOutcome(1, 1), "Miss");
    assert.equal(classifyEpsOutcome(0.99, 1), "Miss");
    assert.equal(classifyEpsOutcome(null, 1), null);
  });
});

describe("normalizeLastFourQuarters", () => {
  it("returns the four newest reported quarters and ignores estimates without actuals", () => {
    const quarters = normalizeLastFourQuarters([
      { period: "2025-03-31", actual: 1.2, estimate: 1.1 },
      { period: "2025-06-30", actual: 1.1, estimate: 1.1 },
      { period: "2025-09-30", actual: 1.3, estimate: 1.2 },
      { period: "2025-12-31", actual: 1.4, estimate: 1.3 },
      { period: "2026-03-31", actual: 1.5, estimate: 1.4 },
      { period: "2026-06-30", actual: null, estimate: 1.6 },
    ]);

    assert.deepEqual(
      quarters.map(({ period, outcome }) => [period, outcome]),
      [
        ["2026-03-31", "Beat"],
        ["2025-12-31", "Beat"],
        ["2025-09-30", "Beat"],
        ["2025-06-30", "Miss"],
      ]
    );
  });

  it("orders quarter labels chronologically when provider dates are missing", () => {
    const quarters = normalizeLastFourQuarters([
      { year: 2025, quarter: 4, actual: 1, estimate: 1 },
      { year: 2026, quarter: 1, actual: 2, estimate: 1 },
      { year: 2026, quarter: 2, actual: 3, estimate: 2 },
    ]);
    assert.deepEqual(
      quarters.map(({ period }) => period),
      ["Q2 2026", "Q1 2026", "Q4 2025"]
    );
  });
});

describe("formatTraderCount", () => {
  it("uses singular only for one trader", () => {
    assert.equal(formatTraderCount(1), "1 trader");
    assert.equal(formatTraderCount(0), "0 traders");
    assert.equal(formatTraderCount(2), "2 traders");
  });
});

describe("validateTradeAmount", () => {
  it("starts with an empty amount rather than a balance-independent default", () => {
    assert.equal(DEFAULT_TRADE_AMOUNT, "");
    assert.equal(validateTradeAmount(DEFAULT_TRADE_AMOUNT, 0, true), "empty");
  });

  it("rejects empty, zero, invalid, and over-balance amounts", () => {
    assert.equal(validateTradeAmount("", 10, true), "empty");
    assert.equal(validateTradeAmount("0", 10, true), "zero");
    assert.equal(validateTradeAmount("abc", 10, true), "invalid");
    assert.equal(validateTradeAmount("11", 10, true), "over-balance");
    assert.equal(validateTradeAmount("5", 10, true), null);
  });

  it("does not compare against an unknown disconnected balance", () => {
    assert.equal(validateTradeAmount("5", 0, false), null);
  });
});
