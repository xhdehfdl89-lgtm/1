import test from "node:test";
import assert from "node:assert/strict";
import {
  SAMPLE_PASTE_TEXT,
  analyzeLevData,
  buildArchSessions,
  calcEMA,
  calcFeePct,
  calcLiqPrice,
  calcNetPct,
  calcRiskReward,
  calcSummaryStats,
  generateSyntheticCandles,
  gradeReview,
  inferLeverage,
  normalizeGameLev,
  parseCandlesCSV,
  parseOrders,
  parsePositions,
  resolveEffectiveLev,
} from "./pure";
import type { PracticeArchive, Trade } from "./types";

test("normalizeGameLev snaps values to 20/30/50 presets", () => {
  assert.equal(normalizeGameLev(10), 20);
  assert.equal(normalizeGameLev(20), 20);
  assert.equal(normalizeGameLev(25), 30);
  assert.equal(normalizeGameLev(30), 30);
  assert.equal(normalizeGameLev(40), 50);
  assert.equal(normalizeGameLev(100), 50);
});

test("calcNetPct deducts round-trip fees and caps loss at -100%", () => {
  // LONG 10x with 0% fee and +1% price move => +10%
  assert.equal(calcNetPct("LONG", 100, 101, 10, 0), 10);
  // SHORT 10x with 0% fee and -1% price move => +10%
  assert.equal(calcNetPct("SHORT", 100, 99, 10, 0), 10);
  // LONG 20x with 0.05% one-way fee on flat trade: fee = 0.05 * 20 * 2 = 2%
  assert.equal(calcFeePct(100, 100, 20, 0.05), 2);
  assert.equal(calcNetPct("LONG", 100, 100, 20, 0.05), -2);
  // Extreme loss caps at -100%
  assert.equal(calcNetPct("LONG", 100, 50, 20, 0.05), -100);
});

test("calcLiqPrice honors custom floor balance for challenge rules", () => {
  // 100,000 seed, -50% floor (50,000), 10x long, 0% fee => max loss ratio 0.5 => liq at 95,000
  const lp = calcLiqPrice("LONG", 100000, 10, 100000, 50000, 0);
  assert.equal(Math.round(lp), 95000);
  // Short counterpart => liq at 105,000
  const sp = calcLiqPrice("SHORT", 100000, 10, 100000, 50000, 0);
  assert.equal(Math.round(sp), 105000);
  // Already busted => 0
  assert.equal(calcLiqPrice("LONG", 100000, 10, 50000, 50000, 0), 0);
});

test("calcRiskReward computes R:R ratio accurately", () => {
  assert.equal(calcRiskReward("LONG", 100, 95, 115), 3);
  assert.equal(calcRiskReward("SHORT", 100, 105, 85), 3);
  // Invalid side (SL on profit side) returns null
  assert.equal(calcRiskReward("LONG", 100, 105, 115), null);
  assert.equal(calcRiskReward("LONG", 100, null, 115), null);
});

test("gradeReview categorizes review attempts accurately", () => {
  assert.equal(gradeReview("LONG", 15, "LONG", 10).code, "PERFECT");
  assert.equal(gradeReview("LONG", 5, "LONG", 10).code, "PASS");
  assert.equal(gradeReview("LONG", -2, "LONG", 10).code, "DIR_ONLY");
  assert.equal(gradeReview("SHORT", 4, "LONG", 10).code, "ALT_WIN");
  assert.equal(gradeReview("SHORT", -5, "LONG", 10).code, "WRONG");
  assert.equal(gradeReview("LONG", 5, null, null).code, "FREE");
});

test("parsePositions parses sample exchange paste text cleanly", () => {
  const trades = parsePositions(SAMPLE_PASTE_TEXT, 20);
  assert.equal(trades.length, 4);
  assert.equal(trades[0].symbol, "BTCUSDT");
  assert.equal(trades[0].side, "LONG");
  assert.equal(trades[0].entry, 91250);
  assert.equal(trades[0].exit, 93420);
  assert.equal(trades[0].pct, 23.76);
  assert.equal(trades[1].side, "SHORT");
  assert.equal(trades[1].pct, -8);
});

test("parseOrders matches Buy Long and Close Long and ignores Canceled", () => {
  const raw = `ETHUSDT Perpetual
2026-12-01 10:00:00 Buy Long 10X
1000 USDT 3000
0.5 USDT Completed
2026-12-01 11:00:00 Close Long (Sell) 10X
1050 USDT 3150
50 USDT
0.5 USDT Completed
2026-12-01 12:00:00 Buy Long 10X
500 USDT 3200
0 USDT Canceled`;
  const trades = parseOrders(raw, 10, 0.05);
  assert.equal(trades.length, 1);
  assert.equal(trades[0].symbol, "ETHUSDT");
  assert.equal(trades[0].side, "LONG");
  // Margin = 100, net pnl = 50 - 1 = 49 => +49%
  assert.equal(trades[0].pct, 49);
});

test("parseCandlesCSV parses OHLCV rows and sorts chronologically", () => {
  const csv = `1700000900,101,105,100,104,50
1700000000,100,102,99,101,40`;
  const candles = parseCandlesCSV(csv, "15m");
  assert.equal(candles.length, 2);
  assert.ok(candles[0].time < candles[1].time);
  assert.equal(candles[0].open, 100);
  assert.equal(candles[1].close, 104);
});

test("calcEMA returns warmup nulls then accurate exponential averages", () => {
  const candles = Array.from({ length: 5 }, (_, i) => ({
    time: i * 60000,
    open: 10,
    high: 10,
    low: 10,
    close: 10 + i * 2,
    volume: 1,
    closeTime: (i + 1) * 60000 - 1,
  }));
  const ema3 = calcEMA(candles, 3);
  assert.equal(ema3[0], null);
  assert.equal(ema3[1], null);
  assert.equal(ema3[2], 12); // SMA(10, 12, 14)
  assert.equal(ema3[3], 14); // 16 * 0.5 + 12 * 0.5
});

test("analyzeLevData and calcSummaryStats handle equity and optimal leverage", () => {
  const trades: Trade[] = [
    { openTime: "2026-12-01 00:00:00", closeTime: "2026-12-01 01:00:00", date: "2026-12-01", symbol: "BTCUSDT", side: "LONG", usedLev: 10, entry: 100, exit: 102, pct: 20, memo: "" },
    { openTime: "2026-12-02 00:00:00", closeTime: "2026-12-02 01:00:00", date: "2026-12-02", symbol: "BTCUSDT", side: "LONG", usedLev: 10, entry: 100, exit: 99, pct: -10, memo: "" },
    { openTime: "2026-12-03 00:00:00", closeTime: "2026-12-03 01:00:00", date: "2026-12-03", symbol: "BTCUSDT", side: "LONG", usedLev: 10, entry: 100, exit: 103, pct: 30, memo: "" },
  ];
  const stats = calcSummaryStats(trades);
  assert.equal(stats.n, 3);
  assert.equal(stats.wins, 2);
  assert.equal(stats.losses, 1);
  assert.ok(Math.abs(stats.wr - 66.666) < 0.1);
  assert.equal(stats.pf, 5);

  const an = analyzeLevData(trades, 0, true);
  assert.ok(an.bL > 0);
  assert.ok(an.bP > 0);
  assert.equal(an.aL, false);
});

test("buildArchSessions groups bust and active sessions properly", () => {
  const archive: PracticeArchive = {
    reviews: [],
    games: [
      { id: "1", createdAt: 1700000000000, sessionId: "s1", symbol: "BTCUSDT", tf: "15m", openTime: 1700000000000, closeTime: 1700000900000, side: "LONG", usedLev: 20, entry: 100, exit: 101, pct: 18, reason: "익절", endBal: 118000 },
      { id: "2", createdAt: 1700001000000, sessionId: "s1", symbol: "BTCUSDT", tf: "15m", openTime: 1700001000000, closeTime: 1700001900000, side: "SHORT", usedLev: 20, entry: 101, exit: 106, pct: -100, reason: "강제청산", endBal: 50000 },
      { id: "3", createdAt: 1700002000000, sessionId: "s2", symbol: "BTCUSDT", tf: "15m", openTime: 1700002000000, closeTime: 1700002900000, side: "LONG", usedLev: 20, entry: 100, exit: 102, pct: 38, reason: "수동청산", endBal: 138000 },
    ],
    sessMeta: {
      s1: { status: "bust", lev: 20, liq: 50 },
      s2: { status: "active", lev: 20, liq: 50 },
    },
    curRvSessId: "rv1",
    curGmSessId: "s2",
    migrated: true,
  };
  const sessions = buildArchSessions(archive, "game", "UTC");
  assert.equal(sessions.length, 2);
  // Newest first
  assert.equal(sessions[0].id, "s2");
  assert.equal(sessions[0].status, "active");
  assert.equal(sessions[0].survival, 1);
  assert.equal(sessions[1].id, "s1");
  assert.equal(sessions[1].status, "bust");
  assert.equal(sessions[1].survival, 1);
  assert.equal(sessions[1].bustAt, 2);
});

test("generateSyntheticCandles creates deterministic valid OHLCV candles", () => {
  const a = generateSyntheticCandles("BTCUSDT", "15m", 100, 1700000000000);
  const b = generateSyntheticCandles("BTCUSDT", "15m", 100, 1700000000000);
  assert.equal(a.length, 100);
  assert.deepEqual(a, b);
  for (const c of a) {
    assert.ok(c.high >= Math.max(c.open, c.close));
    assert.ok(c.low <= Math.min(c.open, c.close));
    assert.ok(c.volume > 0);
  }
});

test("inferLeverage and parsePositions auto-detect 3x leverage even when default is 10x", () => {
  // 2% price move with 6% ROE => 3x (no fee)
  assert.equal(inferLeverage("LONG", 60000, 61200, 6.0, 0), 3);
  // 2% price move with 0.05% fee per side (~0.1% RT) => SHORT 60000->61200 net -2.1% * 3 = -6.3%
  assert.equal(inferLeverage("SHORT", 60000, 61200, -6.3, 0.05), 3);
  // Tiny move should return null rather than guessing wildly
  assert.equal(inferLeverage("LONG", 60000, 60010, 1.0, 0.05), null);

  const pasted = [
    "BTCUSDT Perpetual",
    "2026-12-16 09:15:00  2026-12-16 10:15:00  60000  61200  Long",
    "+60.00 USDT (+6.00%)",
  ].join("\n");
  const parsed = parsePositions(pasted, 10, 0);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].usedLev, 3);
});

test("analyzeLevData corrects mislabeled 10x default on real 3x trades", () => {
  const wrongDefaultTrades: Trade[] = [
    { openTime: "2026-12-01 00:00:00", closeTime: "2026-12-01 01:00:00", date: "2026-12-01", symbol: "BTCUSDT", side: "LONG", usedLev: 10, entry: 100, exit: 104, pct: 12, memo: "" },
    { openTime: "2026-12-02 00:00:00", closeTime: "2026-12-02 01:00:00", date: "2026-12-02", symbol: "BTCUSDT", side: "LONG", usedLev: 10, entry: 100, exit: 98, pct: -6, memo: "" },
  ];
  assert.equal(resolveEffectiveLev(wrongDefaultTrades[0], 0), 3);
  assert.equal(resolveEffectiveLev(wrongDefaultTrades[1], 0), 3);

  const an = analyzeLevData(wrongDefaultTrades, 0, true);
  // Real worst 1x move is -2% (-6% / 3x), NOT -0.6% (-6% / 10x)
  assert.ok(Math.abs(an.mR - -0.02) < 1e-6);
  assert.ok(Math.abs(an.lLim - 50) < 0.01);
});

test("analyzeLevData selects risk-adjusted leverage lower than raw max-return leverage", () => {
  const trades: Trade[] = [
    { openTime: "2026-12-01 00:00:00", closeTime: "2026-12-01 01:00:00", date: "2026-12-01", symbol: "BTCUSDT", side: "LONG", usedLev: 3, entry: 100, exit: 104, pct: 12, memo: "" },
    { openTime: "2026-12-02 00:00:00", closeTime: "2026-12-02 01:00:00", date: "2026-12-02", symbol: "BTCUSDT", side: "LONG", usedLev: 3, entry: 100, exit: 98, pct: -6, memo: "" },
    { openTime: "2026-12-03 00:00:00", closeTime: "2026-12-03 01:00:00", date: "2026-12-03", symbol: "BTCUSDT", side: "LONG", usedLev: 3, entry: 100, exit: 103, pct: 9, memo: "" },
  ];
  const an = analyzeLevData(trades, 0, true);
  assert.ok(an.rawBL > an.bL, `expected rawBL (${an.rawBL}) > risk-adjusted bL (${an.bL})`);
  assert.ok(an.bP > 0, "risk-adjusted leverage should remain profitable");
  assert.ok(an.bMdd < 0.35, `expected comfortable MDD (<35%), got ${(an.bMdd * 100).toFixed(1)}%`);
});

