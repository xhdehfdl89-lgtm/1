import type {
  ArchiveSession,
  Candle,
  ChallengeRecord,
  GameBest,
  LevAnalysis,
  PracticeArchive,
  PracticeRecord,
  Side,
  SummaryStats,
  Timeframe,
  TimezoneMode,
  Trade,
} from "./types";

export const LEVS = [1, 3, 5, 10, 20] as const;
export const CHAL_LEVS = [20, 30, 50] as const;
export const CHAL_LIQS = [10, 20, 30, 40, 50] as const;
export const CHAL_MIN_TRADES = 100;
export const FIXED_SEED = 100000;
export const REVIEW_FIXED_LEV = 10;
export const SESS_MAX = 100;
export const SEEDS = [50000, 100000, 200000, 500000, 1000000] as const;
export const TIMEFRAMES: Timeframe[] = ["1m", "5m", "15m", "1h", "4h", "1d", "1w"];

export const TFM: Record<Timeframe, number> = {
  "1m": 60000,
  "5m": 300000,
  "15m": 900000,
  "1h": 3600000,
  "4h": 14400000,
  "1d": 86400000,
  "1w": 604800000,
};

export function normalizeGameLev(v: number | string): 20 | 30 | 50 {
  const n = Number(v) || 20;
  if (n >= 40) return 50;
  if (n >= 25) return 30;
  return 20;
}

export function chalKey(lev: number, liq: number): string {
  return `${lev}_${liq}`;
}

export function defBest(baseSeed = FIXED_SEED): GameBest {
  return {
    bestSeed: baseSeed,
    bestWinRate: 0,
    bestWinRateGames: 0,
    bestStreak: 0,
    bestSurvival: 0,
    bestRunPct: 0,
    bestStreakPct: 0,
    curStreakPctEq: 1,
    curStreak: 0,
    curSurvival: 0,
    curRunTrades: 0,
    curRunWins: 0,
    totalRuns: 1,
    runId: 1,
    runLev: null,
    runLiq: null,
    runPure: true,
    runMaxStreak: 0,
    runStartSeed: baseSeed,
    runElapsedMs: 0,
    runBars: 0,
    lastRecordRunId: null,
  };
}

export function pDec(n: number): number {
  return n >= 1000 ? 1 : n >= 10 ? 2 : 4;
}

export function fPr(n: number | null | undefined): string {
  if (n == null || !isFinite(n)) return "-";
  return n.toLocaleString("ko-KR", { maximumFractionDigits: pDec(n) });
}

export function fP(n: number): string {
  const safe = isFinite(n) ? n : 0;
  return (
    (safe > 0 ? "+" : "") +
    safe.toLocaleString("ko-KR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) +
    "%"
  );
}

export function fM(n: number): string {
  return Math.round(isFinite(n) ? n : 0).toLocaleString("ko-KR") + "원";
}

export function fSeed(n: number): string {
  return n >= 10000 ? Math.round(n / 10000) + "만원" : fM(n);
}

export function pnlClass(n: number): string {
  return n > 0 ? "text-[#00c087]" : n < 0 ? "text-[#ff495f]" : "text-zinc-300";
}

export function tzParts(ms: number, tz: TimezoneMode) {
  const d = new Date(ms);
  const u = tz === "UTC";
  return {
    y: u ? d.getUTCFullYear() : d.getFullYear(),
    m: (u ? d.getUTCMonth() : d.getMonth()) + 1,
    d: u ? d.getUTCDate() : d.getDate(),
    hh: u ? d.getUTCHours() : d.getHours(),
    mm: u ? d.getUTCMinutes() : d.getMinutes(),
    ss: u ? d.getUTCSeconds() : d.getSeconds(),
  };
}

export function fmtAxisTime(ms: number, tf: Timeframe, tz: TimezoneMode): string {
  const p = tzParts(ms, tz);
  const pad = (n: number) => String(n).padStart(2, "0");
  return tf === "1d" || tf === "1w"
    ? `${String(p.y).slice(2)}/${p.m}/${p.d}`
    : `${p.m}/${p.d} ${pad(p.hh)}:${pad(p.mm)}`;
}

export function fmtFullTime(ms: number | null | undefined, tz: TimezoneMode, withSec = false): string {
  if (ms == null || isNaN(ms)) return "-";
  const p = tzParts(ms, tz);
  const pad = (n: number) => String(n).padStart(2, "0");
  const base = `${p.y}-${pad(p.m)}-${pad(p.d)} ${pad(p.hh)}:${pad(p.mm)}`;
  return withSec ? `${base}:${pad(p.ss)}` : base;
}

export function fmtDur(ms: number): string {
  const mins = Math.max(0, Math.round(Math.abs(ms) / 60000));
  if (mins < 60) return `${mins}분`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h < 24) return `${h}시간${m ? ` ${m}분` : ""}`;
  const d = Math.floor(h / 24);
  const rh = h % 24;
  return `${d}일${rh ? ` ${rh}시간` : ""}`;
}

export function fmtElapsedLong(ms: number): string {
  if (!ms || ms <= 0) return "0분";
  const m = Math.max(1, Math.round(ms / 60000));
  if (m < 60) return `${m}분`;
  const h = Math.floor(m / 60);
  const rm = m % 60;
  if (h < 24) return `${h}시간${rm ? ` ${rm}분` : ""}`;
  const d = Math.floor(h / 24);
  const rh = h % 24;
  if (d < 30) return `${d}일${rh ? ` ${rh}시간` : ""}`;
  const mo = Math.floor(d / 30);
  const rd = d % 30;
  if (mo < 12) return `${mo}개월${rd ? ` ${rd}일` : ""}`;
  const y = Math.floor(mo / 12);
  const rmo = mo % 12;
  return `${y}년${rmo ? ` ${rmo}개월` : ""}`;
}

export function pMs(s: string | number | null | undefined, tz: TimezoneMode = "LOCAL"): number | null {
  if (s == null || s === "") return null;
  if (typeof s === "number") return isFinite(s) ? s : null;
  let x = s.trim().replace(" ", "T");
  if (tz === "UTC" && !x.endsWith("Z") && !/[+-]\d{2}:\d{2}$/.test(x)) x += "Z";
  const m = Date.parse(x);
  return isNaN(m) ? null : m;
}

export function tradeKey(t: Trade | null | undefined): string {
  if (!t) return "";
  return `${t.openTime || t.date || ""}_${(t.symbol || "").toUpperCase()}_${t.side || ""}`;
}

export function calcFeePct(entry: number | null, exit: number | null, lev: number, feeRatePct: number): number {
  if (!feeRatePct || feeRatePct <= 0) return 0;
  const lv = lev || 1;
  const ratio = entry && entry > 0 && exit && exit > 0 ? 1 + exit / entry : 2;
  return feeRatePct * lv * ratio;
}

export function calcNetPct(
  side: Side,
  entry: number,
  exit: number,
  lev: number,
  feeRatePct: number,
): number {
  if (!entry || entry <= 0 || !exit || exit <= 0) return 0;
  const lv = lev || 1;
  const r1 = side === "LONG" ? (exit - entry) / entry : (entry - exit) / entry;
  const gross = r1 * lv * 100;
  const fee = calcFeePct(entry, exit, lv, feeRatePct);
  return Math.max(-100, Math.round((gross - fee) * 100) / 100);
}

export function calcLiqPrice(
  side: Side,
  entry: number,
  lev: number,
  balance: number,
  floorBalance: number,
  feeRatePct: number,
): number {
  if (!lev || lev < 1 || !entry || entry <= 0) return 0;
  if (balance <= floorBalance) return 0;
  const maxLossRatio = Math.min(1, (balance - floorBalance) / balance);
  const f = Math.max(0, feeRatePct) / 100;
  if (side === "LONG") {
    const p = (entry * (1 + f - maxLossRatio / lev)) / Math.max(0.0001, 1 - f);
    return p > 0 ? p : 0;
  }
  const p = (entry * (1 - f + maxLossRatio / lev)) / (1 + f);
  return p > 0 ? p : 0;
}

export function calcRiskReward(
  side: Side,
  entry: number,
  sl: number | null,
  tp: number | null,
): number | null {
  if (!entry || sl == null || tp == null) return null;
  const risk = side === "LONG" ? entry - sl : sl - entry;
  const reward = side === "LONG" ? tp - entry : entry - tp;
  if (risk <= 0 || reward <= 0) return null;
  return Math.round((reward / risk) * 100) / 100;
}

export function calcTradeDurMs(
  rec: { openTime?: string | number; closeTime?: string | number; tf?: Timeframe; durMs?: number },
  fallbackTf: Timeframe,
  tz: TimezoneMode = "LOCAL",
): number {
  const barMs = TFM[rec.tf || fallbackTf] || 900000;
  if (typeof rec.durMs === "number" && rec.durMs > 0) return rec.durMs;
  const ot = pMs(rec.openTime, tz);
  const ct = pMs(rec.closeTime, tz);
  if (ot && ct && ct > ot) return ct - ot;
  return barMs;
}

export function calcTradeBars(
  rec: { openTime?: string | number; closeTime?: string | number; tf?: Timeframe; durMs?: number; bars?: number },
  fallbackTf: Timeframe,
  tz: TimezoneMode = "LOCAL",
): number {
  if (typeof rec.bars === "number" && rec.bars > 0) return rec.bars;
  const barMs = TFM[rec.tf || fallbackTf] || 900000;
  return Math.max(1, Math.round(calcTradeDurMs(rec, fallbackTf, tz) / barMs));
}

export function calcListElapsed(
  list: Array<{ openTime?: string | number; closeTime?: string | number; tf?: Timeframe; durMs?: number; bars?: number }>,
  fallbackTf: Timeframe,
  tz: TimezoneMode = "LOCAL",
): { ms: number; bars: number } {
  let ms = 0;
  let bars = 0;
  for (let i = 0; i < list.length; i++) {
    ms += calcTradeDurMs(list[i], fallbackTf, tz);
    bars += calcTradeBars(list[i], fallbackTf, tz);
  }
  return { ms, bars };
}

export function gradeReview(
  mySide: Side,
  myPct: number,
  origSide: Side | null | undefined,
  origPct: number | null | undefined,
): { code: string; label: string } {
  if (origSide == null || origPct == null) return { code: "FREE", label: "자유연습" };
  const dirOk = mySide === origSide;
  if (dirOk && myPct >= 0 && myPct >= origPct) return { code: "PERFECT", label: "완벽 정답" };
  if (dirOk && myPct >= 0) return { code: "PASS", label: "방향·수익 정답" };
  if (dirOk) return { code: "DIR_ONLY", label: "방향만 정답" };
  if (!dirOk && myPct > 0) return { code: "ALT_WIN", label: "역방향 익절" };
  return { code: "WRONG", label: "오답" };
}

export function calcEMA(candles: Candle[], period: number): Array<number | null> {
  const out: Array<number | null> = new Array(candles.length).fill(null);
  if (candles.length < period || period <= 0) return out;
  const k = 2 / (period + 1);
  let sum = 0;
  for (let i = 0; i < period; i++) sum += candles[i].close;
  let prev = sum / period;
  out[period - 1] = prev;
  for (let i = period; i < candles.length; i++) {
    prev = candles[i].close * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

export function simCompound(br: number[], lev: number): number {
  let e = 1;
  for (let i = 0; i < br.length; i++) {
    e *= 1 + br[i] * lev;
    if (e <= 0) return 0;
  }
  return e;
}

export function simCompoundWithMdd(br: number[], lev: number): { e: number; mdd: number } {
  let e = 1;
  let peak = 1;
  let mdd = 0;
  for (let i = 0; i < br.length; i++) {
    e = Math.max(0, e * (1 + br[i] * lev));
    if (e > peak) peak = e;
    const dd = peak > 0 ? (peak - e) / peak : 1;
    if (dd > mdd) mdd = dd;
    if (e <= 0) return { e: 0, mdd: 1 };
  }
  return { e, mdd };
}

export function inferLeverage(
  side: Side,
  entry: number | null | undefined,
  exit: number | null | undefined,
  pct: number | null | undefined,
  feeRatePct = 0,
): number | null {
  const en = Number(entry) || 0;
  const ex = Number(exit) || 0;
  const roe = Number(pct);
  if (en <= 0 || ex <= 0 || !isFinite(roe) || roe === 0) return null;

  const rawMove = side === "LONG" ? (ex - en) / en : (en - ex) / en;
  const fee = Math.max(0, feeRatePct) / 100;
  const netMove = rawMove - fee * (1 + ex / en);
  const rawPct = rawMove * 100;
  const netPct = netMove * 100;

  const candidates: number[] = [];
  if (Math.abs(netPct) >= 0.1 && Math.sign(roe) === Math.sign(netPct)) {
    candidates.push(roe / netPct);
  }
  if (Math.abs(rawPct) >= 0.1 && Math.sign(roe) === Math.sign(rawPct)) {
    candidates.push(roe / rawPct);
  }
  if (!candidates.length) return null;

  const pick =
    candidates.length === 2
      ? Math.abs(candidates[0] - Math.round(candidates[0])) <=
        Math.abs(candidates[1] - Math.round(candidates[1])) + 0.08
        ? candidates[0]
        : candidates[1]
      : candidates[0];

  const rounded = Math.round(pick);
  if (!isFinite(rounded) || rounded < 1 || rounded > 125) return null;
  const tol = Math.max(0.45, rounded * 0.18);
  if (Math.abs(pick - rounded) > tol) return null;
  return rounded;
}

export function resolveEffectiveLev(
  t: { side: Side; usedLev?: number; entry?: number | null; exit?: number | null; pct?: number },
  feeRatePct = 0,
): number {
  const inferred = inferLeverage(t.side, t.entry, t.exit, t.pct, feeRatePct);
  if (inferred !== null) return inferred;
  return Math.max(1, Number(t.usedLev) || 1);
}

export function analyzeLevData(
  list: Array<Trade | PracticeRecord>,
  feeRatePct: number,
  isReal: boolean,
  opts?: { floorRatio?: number; useEndBal?: boolean; baseSeed?: number },
): LevAnalysis {
  const floorRatio = typeof opts?.floorRatio === "number" ? Math.max(0, Math.min(0.99, opts.floorRatio)) : 0;
  const useEndBal = !!opts?.useEndBal;
  const baseSeed = opts?.baseSeed || FIXED_SEED;
  const track = [1, 3, 5, 10, 20, 30, 50];
  const eq: Record<number, number> = {};
  const lq: Record<number, boolean> = {};
  track.forEach((lv) => {
    eq[lv] = 1;
    lq[lv] = false;
  });

  let aE = 1;
  let aL = false;
  const bR: number[] = [];
  const fee = Math.max(0, feeRatePct) / 100;

  const rows = list.map((t, i) => {
    const L = isReal ? resolveEffectiveLev(t, feeRatePct) : Number(t.usedLev) || 1;
    const pct = Number(t.pct) || 0;
    const en = Number(t.entry) || 0;
    const ex = Number(t.exit) || 0;
    const maeP = "maePrice" in t ? Number(t.maePrice) || 0 : 0;
    const reason = "reason" in t ? t.reason : "";
    const endBal = "endBal" in t && typeof t.endBal === "number" ? t.endBal : null;

    let r1: number;
    let maeR1: number | null = null;
    if (!isReal && en > 0 && ex > 0 && (t.side === "LONG" || t.side === "SHORT")) {
      const move = t.side === "LONG" ? (ex - en) / en : (en - ex) / en;
      r1 = move - fee * (1 + ex / en);
      if (maeP > 0) {
        const mm = t.side === "LONG" ? (maeP - en) / en : (en - maeP) / en;
        maeR1 = mm - fee * (1 + maeP / en);
      }
    } else {
      r1 = pct / L / 100;
    }

    bR.push(r1);
    if (!aL) {
      if (useEndBal && endBal !== null && isFinite(endBal)) {
        aE = Math.max(0, endBal / baseSeed);
      } else {
        aE = Math.max(0, aE * (1 + pct / 100));
      }
      if (aE <= floorRatio || reason === "강제청산" || pct <= -99.9) {
        if (!useEndBal) aE = Math.max(0, Math.min(aE, floorRatio));
        aL = true;
      }
    }

    const res: Record<number, { p: number; l: boolean }> = {};
    track.forEach((lv) => {
      if (!lq[lv]) {
        if (maeR1 !== null && eq[lv] * (1 + maeR1 * lv) <= floorRatio) {
          eq[lv] = floorRatio;
          lq[lv] = true;
        } else {
          eq[lv] *= 1 + r1 * lv;
          if (eq[lv] <= floorRatio) {
            eq[lv] = floorRatio;
            lq[lv] = true;
          }
        }
      }
      res[lv] = { p: (eq[lv] - 1) * 100, l: lq[lv] };
    });

    const dtRaw =
      "date" in t && t.date
        ? t.date
        : t.openTime
          ? typeof t.openTime === "number"
            ? fmtFullTime(t.openTime, "LOCAL", false).slice(0, 10)
            : String(t.openTime).slice(0, 10)
          : "-";
    return { t, i, dt: dtRaw, bp: r1 * 100, ap: (aE - 1) * 100, al: aL, res };
  });

  let bL = 0;
  let bE = 1;
  let bMdd = 0;
  let rawBL = 0;
  let rawBE = 1;
  let bestScore = 0;
  let mR = 0;
  let lLim = Infinity;
  if (bR.length) {
    mR = Math.min(...bR);
    lLim = mR < 0 ? -1 / mR : Infinity;
    const sm = Math.min(100, isFinite(lLim) ? Math.max(0, lLim - 0.05) : 100);
    for (let x = 0.1; x <= sm + 1e-9; x += 0.1) {
      const rl = Math.round(x * 10) / 10;
      const { e, mdd } = simCompoundWithMdd(bR, rl);
      if (e > rawBE) {
        rawBE = e;
        rawBL = rl;
      }
      if (e > 1) {
        const worstLoss = Math.abs(Math.min(0, mR * rl));
        const risk = Math.max(mdd, worstLoss, mR >= 0 ? rl * 0.015 : 0);
        // Risk-adjusted log-growth score: favors comfortable drawdown over tiny extra peak return
        const score = Math.log(e) / (1 + 2.5 * risk + 4 * risk * risk);
        if (score > bestScore) {
          bestScore = score;
          bE = e;
          bL = rl;
          bMdd = mdd;
        }
      }
    }
  }
  const hL = Math.round((bL / 2) * 10) / 10;
  const hE = simCompound(bR, hL);

  return {
    rows,
    bR,
    eq,
    lq,
    aE,
    aL,
    bL,
    bE,
    bP: (bE - 1) * 100,
    bMdd,
    rawBL,
    hL,
    hP: (hE - 1) * 100,
    mR,
    lLim,
  };
}

export function calcSummaryStats(list: Array<Trade | PracticeRecord>): SummaryStats {
  const n = list.length;
  let wins = 0;
  let sumPct = 0;
  let sum1x = 0;
  let sumWin = 0;
  let sumLoss = 0;
  let eq = 1;
  let maxLoss = 0;
  let liqs = 0;
  for (let i = 0; i < n; i++) {
    const x = list[i];
    const p = Number(x.pct) || 0;
    const lv = Number(x.usedLev) || 1;
    if (p >= 0) {
      wins++;
      sumWin += p;
    } else {
      sumLoss += p;
    }
    if (p < maxLoss) maxLoss = p;
    if (p <= -99.9 || ("reason" in x && x.reason === "강제청산")) liqs++;
    sumPct += p;
    sum1x += p / lv;
    eq = Math.max(0, eq * (1 + p / 100));
  }
  const wr = n ? (wins / n) * 100 : 0;
  const avg = n ? sumPct / n : 0;
  const avg1 = n ? sum1x / n : 0;
  const cum = (eq - 1) * 100;
  const pf = Math.abs(sumLoss) > 0 ? sumWin / Math.abs(sumLoss) : sumWin > 0 ? Infinity : 0;
  return { n, wins, losses: n - wins, wr, avg, avg1, cum, eq, maxLoss, liqs, pf };
}

export function buildSeries(list: Array<Trade | PracticeRecord>): { ret: number[]; wr: number[] } {
  const ret = [0];
  const wr: number[] = [];
  let eq = 1;
  let wins = 0;
  for (let i = 0; i < list.length; i++) {
    const p = Number(list[i].pct) || 0;
    eq = Math.max(0, eq * (1 + p / 100));
    ret.push((eq - 1) * 100);
    if (p >= 0) wins++;
    wr.push((wins / (i + 1)) * 100);
  }
  return { ret, wr };
}

export function isArchBust(rec: PracticeRecord | null | undefined): boolean {
  return !!(rec && (rec.reason === "강제청산" || (Number(rec.pct) || 0) <= -99.9));
}

export function buildArchSessions(
  archive: PracticeArchive,
  mode: "review" | "game",
  tz: TimezoneMode,
): ArchiveSession[] {
  const arr = mode === "game" ? archive.games : archive.reviews;
  const curId = mode === "game" ? archive.curGmSessId : archive.curRvSessId;
  const groups: Array<{
    id: string;
    indices: number[];
    items: PracticeRecord[];
    dayKey?: string;
    startMs?: number;
    startParts?: ReturnType<typeof tzParts>;
  }> = [];
  const map: Record<string, (typeof groups)[number]> = {};
  let legIdx = 0;
  let legKey: string | null = null;
  let legCnt = 0;

  for (let i = 0; i < arr.length; i++) {
    const rec = arr[i];
    let sid = rec && typeof rec.sessionId === "string" && rec.sessionId ? rec.sessionId : null;
    if (!sid) {
      if (!legKey || legCnt >= SESS_MAX) {
        legIdx++;
        legKey = `${mode}_legacy_${legIdx}`;
        legCnt = 0;
      }
      sid = legKey;
      legCnt++;
      if (isArchBust(rec)) {
        legKey = null;
        legCnt = 0;
      }
    }
    if (!map[sid]) {
      map[sid] = { id: sid, indices: [], items: [] };
      groups.push(map[sid]);
    }
    map[sid].indices.push(i);
    map[sid].items.push(rec);
  }

  const dayTotals: Record<string, number> = {};
  groups.forEach((g) => {
    const first = g.items[0];
    const ts =
      (typeof first?.createdAt === "number" && first.createdAt > 0 ? first.createdAt : pMs(first?.openTime, tz)) ||
      Date.now();
    const p = tzParts(ts, tz);
    g.dayKey = `${p.y}년 ${p.m}월 ${p.d}일 기록`;
    g.startMs = ts;
    g.startParts = p;
    dayTotals[g.dayKey] = (dayTotals[g.dayKey] || 0) + 1;
  });

  const daySeen: Record<string, number> = {};
  const pad = (n: number) => String(n).padStart(2, "0");

  return groups
    .map((g): ArchiveSession => {
      const meta = archive.sessMeta[g.id] || { status: "active" };
      const items = g.items;
      const count = items.length;
      let wins = 0;
      let eq = 1;
      let bust = false;
      let bustAt: number | null = null;
      let survival = 0;
      for (let k = 0; k < count; k++) {
        const pct = Number(items[k].pct) || 0;
        if (pct >= 0) wins++;
        eq = Math.max(0, eq * (1 + pct / 100));
        if (isArchBust(items[k])) {
          if (!bust) {
            bust = true;
            bustAt = k + 1;
          }
        } else if (!bust) {
          survival++;
        }
      }
      if (meta.status === "bust" && !bust) bust = true;
      const last = items[count - 1];
      let cumPct = (eq - 1) * 100;
      let finalBal = Math.round(FIXED_SEED * eq);
      if (mode === "game" && last && typeof last.endBal === "number" && isFinite(last.endBal) && meta.lev != null) {
        finalBal = Math.round(last.endBal);
        cumPct = (finalBal / FIXED_SEED - 1) * 100;
      }
      const wr = count ? (wins / count) * 100 : 0;
      let status: ArchiveSession["status"] = "active";
      if (bust) status = "bust";
      else if (count >= SESS_MAX || meta.status === "done") status = "done";
      else if (meta.status === "stopped" || g.id !== curId) status = "stopped";

      const dk = g.dayKey || "기록";
      daySeen[dk] = (daySeen[dk] || 0) + 1;
      const title = dayTotals[dk] > 1 ? `${dk} (${daySeen[dk]}회차)` : dk;
      const sp = g.startParts || tzParts(Date.now(), tz);
      const lev = meta.lev || (items[0]?.usedLev ?? (mode === "game" ? 20 : 10));
      const liq = meta.liq ?? (mode === "game" ? 50 : 100);

      return {
        id: g.id,
        kind: mode,
        title,
        startMs: g.startMs || Date.now(),
        startTimeTxt: `${pad(sp.hh)}:${pad(sp.mm)}`,
        indices: g.indices,
        items,
        count,
        wins,
        losses: count - wins,
        wr,
        cumPct,
        finalBal,
        bust,
        bustAt,
        survival,
        status,
        lev,
        liq,
      };
    })
    .reverse();
}

export function isBetterChallengeRecord(a: ChallengeRecord, b: ChallengeRecord | null): boolean {
  if (!b) return true;
  if (a.bestRoi !== b.bestRoi) return a.bestRoi > b.bestRoi;
  const da = a.lev + (60 - a.liq);
  const db = b.lev + (60 - b.liq);
  if (da !== db) return da > db;
  return (a.bestRoiTrades || 0) > (b.bestRoiTrades || 0);
}

export function recordTierLabel(rec: ChallengeRecord | null, profited: number, total: number) {
  if (!rec) return { tier: "t0", tone: "text-zinc-300 border-zinc-700/70", accent: "text-zinc-300" };
  if (profited === total && total > 0) return { tier: "t6", tone: "text-amber-200 border-amber-400/80", accent: "text-amber-300" };
  if (rec.bestRoi >= 500) return { tier: "t6", tone: "text-amber-200 border-amber-400/80", accent: "text-amber-300" };
  if (rec.bestRoi >= 200) return { tier: "t5", tone: "text-rose-200 border-rose-400/70", accent: "text-rose-300" };
  if (rec.bestRoi >= 100) return { tier: "t4", tone: "text-purple-200 border-purple-400/70", accent: "text-purple-300" };
  if (rec.bestRoi >= 50) return { tier: "t3", tone: "text-amber-200 border-amber-500/70", accent: "text-amber-300" };
  if (rec.bestRoi > 0) return { tier: "t2", tone: "text-sky-200 border-sky-400/70", accent: "text-sky-300" };
  return { tier: "t1", tone: "text-emerald-200 border-emerald-400/60", accent: "text-emerald-300" };
}

export function parseOrders(raw: string, defaultLev: number, feeRatePct: number): Trade[] {
  const ls = raw
    .replace(/[\u200e\u200f\u200b]/g, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const sR = /^([A-Z0-9]{1,20}(?:USDT|USDC|USD))\b(?:\s+(?:Perpetual|Futures|Swap))?$/i;
  const oR =
    /(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2})\s+(Buy Long|Sell Short|Close Long(?:\s*\(Sell\))?|Close Short(?:\s*\(Buy\))?)(?:\s+(\d+(?:\.\d+)?)X)?/i;
  const fR = /^([\d,.]+)\s*(?:USDT|USDC|USD)\s+([\d,.]+)$/i;
  const uR = /^([+-]?[\d,.]+)\s*(?:USDT|USDC|USD)$/i;
  const stR = /^([+-]?[\d,.]+)\s*(?:USDT|USDC|USD)\s+(Completed|Canceled)\b/i;

  interface RawOrd {
    symbol: string;
    time: string;
    isClose: boolean;
    side: Side;
    lev: number;
    fv: number | null;
    ap: number | null;
    uv: number[];
    fee: number;
    st: string | null;
    pnl?: number;
  }

  const ords: RawOrd[] = [];
  let ps = "";
  let cur: RawOrd | null = null;

  for (let i = 0; i < ls.length; i++) {
    const l = ls[i];
    const sm = l.match(sR);
    if (sm) {
      ps = sm[1].toUpperCase();
      continue;
    }
    const om = l.match(oR);
    if (om) {
      const a = om[2].toLowerCase();
      cur = {
        symbol: ps || "BTCUSDT",
        time: om[1],
        isClose: a.indexOf("close") === 0,
        side: a.indexOf("short") !== -1 ? "SHORT" : "LONG",
        lev: om[3] ? Number(om[3]) : defaultLev,
        fv: null,
        ap: null,
        uv: [],
        fee: 0,
        st: null,
      };
      continue;
    }
    if (!cur) continue;
    const fm = l.match(fR);
    if (fm) {
      const fv = Number(fm[1].replace(/,/g, ""));
      const ap = Number(fm[2].replace(/,/g, ""));
      if (fv > 0 && ap > 0) {
        cur.fv = fv;
        cur.ap = ap;
      }
      continue;
    }
    const stm = l.match(stR);
    if (stm) {
      cur.fee = Number(stm[1].replace(/,/g, "")) || 0;
      cur.st = stm[2];
      cur.pnl = cur.uv.length ? cur.uv[cur.uv.length - 1] : 0;
      ords.push(cur);
      cur = null;
      continue;
    }
    const um = l.match(uR);
    if (um) {
      const v = Number(um[1].replace(/,/g, ""));
      if (!isNaN(v)) cur.uv.push(v);
    }
  }

  const val = ords
    .filter((o) => !(o.st && o.st.toLowerCase() === "canceled") && o.fv && o.ap)
    .sort((a, b) => a.time.localeCompare(b.time));

  interface OpenPosAcc {
    sym: string;
    sd: Side;
    ot: string;
    ct: string;
    lv: number;
    oq: number;
    ov: number;
    tm: number;
    cq: number;
    cv: number;
    cp: number;
    tf: number;
    cc: number;
  }

  const op: Record<string, OpenPosAcc> = {};
  const tr: Trade[] = [];

  function fin(p: OpenPosAcc) {
    if (!p || p.oq <= 0 || p.cq <= 0) return;
    let np = p.cp - p.tf;
    if (p.tf <= 0 && feeRatePct > 0) {
      np -= (p.ov + p.cv) * (feeRatePct / 100);
    }
    const pc = p.tm > 0 ? (np / p.tm) * 100 : 0;
    tr.push({
      openTime: p.ot,
      closeTime: p.ct,
      date: p.ot.slice(0, 10),
      symbol: p.sym === "TCUSDT" ? "BTCUSDT" : p.sym,
      side: p.sd,
      usedLev: p.lv,
      entry: p.ov / p.oq,
      exit: p.cv / p.cq,
      pct: Math.round(pc * 100) / 100,
      memo: `순손익 ${np >= 0 ? "+" : ""}${np.toFixed(2)}U${p.cc > 1 ? ` (${p.cc}분할)` : ""}`,
    });
  }

  for (const o of val) {
    const key = `${o.symbol}_${o.side}`;
    const q = (o.fv || 0) / (o.ap || 1);
    const fa = Math.abs(o.fee || 0);
    if (!o.isClose) {
      if (op[key] && op[key].cq > 0) {
        fin(op[key]);
        delete op[key];
      }
      if (!op[key]) {
        op[key] = {
          sym: o.symbol,
          sd: o.side,
          ot: o.time,
          ct: o.time,
          lv: o.lev,
          oq: 0,
          ov: 0,
          tm: 0,
          cq: 0,
          cv: 0,
          cp: 0,
          tf: 0,
          cc: 0,
        };
      }
      op[key].oq += q;
      op[key].ov += o.fv || 0;
      op[key].tm += (o.fv || 0) / o.lev;
      op[key].tf += fa;
    } else {
      const p = op[key];
      if (!p) continue;
      p.cq += q;
      p.cv += o.fv || 0;
      p.cp += o.pnl || 0;
      p.tf += fa;
      p.ct = o.time;
      p.cc++;
      if (p.cq >= p.oq * 0.985) {
        fin(p);
        delete op[key];
      }
    }
  }
  return tr;
}

export function parsePositions(raw: string, defaultLev: number, feeRatePct = 0): Trade[] {
  const rls = raw.replace(/[\u200e\u200f\u200b]/g, "").split(/\r?\n/);
  const ls: string[] = [];
  const tY = /\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}/;
  const tM = /\d{2}\/\d{2}\/\d{4},?\s+\d{2}:\d{2}:\d{2}/;

  for (const r of rls) {
    const ln = r.trim();
    if (!ln) continue;
    if (tY.test(ln) || tM.test(ln)) ls.push(ln);
    else if (ln.indexOf("\t") !== -1) {
      ln.split(/\t+/).forEach((s) => {
        if (s.trim()) ls.push(s.trim());
      });
    } else ls.push(ln);
  }

  const res: Trade[] = [];
  let ps = "";
  let cA: {
    ot: string;
    ct: string;
    dt: string;
    sym: string;
    sd: Side;
    e: number | null;
    x: number | null;
    c: number | null;
    u: number | null;
  } | null = null;
  let dB: {
    s: string;
    l: number | null;
    p: number[];
    u: number | null;
    c: number | null;
    d: Side | null;
  } = { s: "", l: null, p: [], u: null, c: null, d: null };

  const tYg = /\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}/g;
  const tMg = /(\d{2})\/(\d{2})\/(\d{4}),?\s+(\d{2}:\d{2}:\d{2})/g;
  const sR = /^([A-Z0-9]{1,20}(?:USDT|USDC|USD))\b(?:\s+(?:Perpetual|Futures|Swap))?$/i;

  for (const l of ls) {
    const sm = l.match(sR);
    if (sm) {
      ps = sm[1].toUpperCase();
      dB.s = ps;
      continue;
    }
    const tA = l.match(tYg);
    const sA = l.match(/\b(Long|Short)\b/i);
    if (tA && sA) {
      dB = { s: "", l: null, p: [], u: null, c: null, d: null };
      const is = l.match(/\b([A-Z0-9]{2,20}(?:USDT|USDC|USD))\b/i);
      const bf = l
        .slice(0, sA.index)
        .replace(tYg, " ")
        .replace(/\b[A-Z0-9]{2,20}(?:USDT|USDC|USD)\b/gi, " ");
      const ns = (bf.match(/(?:^|\s)(\d[\d,]*(?:\.\d+)?)(?=\s|$)/g) || [])
        .map((x) => Number(x.trim().replace(/,/g, "")))
        .filter((n) => n > 0);
      cA = {
        ot: tA[0],
        ct: tA[tA.length - 1],
        dt: tA[0].slice(0, 10),
        sym: is ? is[1].toUpperCase() : ps || "BTCUSDT",
        sd: sA[1].toUpperCase() === "SHORT" ? "SHORT" : "LONG",
        e: ns[0] || null,
        x: ns[1] || null,
        c: null,
        u: null,
      };
      continue;
    }
    if (cA && cA.c === null) {
      const rm = l.match(/([+-]?[\d,.]+)\s*(?:USDT|USDC|USD)\s*\(\s*([+-]?[\d,.]+)%\s*\)/i);
      if (rm) {
        cA.u = Number(rm[1].replace(/,/g, ""));
        cA.c = Number(rm[2].replace(/,/g, ""));
        const autoLev = inferLeverage(cA.sd, cA.e, cA.x, cA.c, feeRatePct);
        res.push({
          openTime: cA.ot,
          closeTime: cA.ct,
          date: cA.dt,
          symbol: cA.sym === "TCUSDT" ? "BTCUSDT" : cA.sym,
          side: cA.sd,
          usedLev: autoLev ?? defaultLev,
          entry: cA.e,
          exit: cA.x,
          pct: cA.c,
          memo: `${cA.u >= 0 ? "+" : ""}${cA.u}U`,
        });
        cA = null;
        continue;
      }
    }
    const lm = l.match(/^(\d+(?:\.\d+)?)\s*x$/i);
    if (lm) {
      dB.l = Number(lm[1]);
      continue;
    }
    if (/^(Long|Short)$/i.test(l)) {
      dB.d = l.toUpperCase() === "SHORT" ? "SHORT" : "LONG";
      continue;
    }
    if (/^[\d,]+(?:\.\d+)?$/.test(l)) {
      const v = Number(l.replace(/,/g, ""));
      if (v > 0) dB.p.push(v);
      continue;
    }
    const pm = l.match(/^([+-]?[\d,.]+)\s*(?:USDT|USDC|USD)$/i);
    if (pm) {
      dB.u = Number(pm[1].replace(/,/g, ""));
      continue;
    }
    const pcm = l.match(/^([+-]?[\d,.]+)%$/);
    if (pcm) {
      dB.c = Number(pcm[1].replace(/,/g, ""));
      continue;
    }
    tMg.lastIndex = 0;
    const m1 = tMg.exec(l);
    if (m1 && dB.c !== null) {
      const m2 = tMg.exec(l);
      const d1 = `${m1[3]}-${m1[1]}-${m1[2]} ${m1[4]}`;
      const d2 = m2 ? `${m2[3]}-${m2[1]}-${m2[2]} ${m2[4]}` : d1;
      const eB = dB.p[0] || null;
      const xB = dB.p[1] || null;
      const sB: Side =
        dB.d ||
        (eB && xB
          ? (xB - eB >= 0 && dB.c >= 0) || (xB - eB < 0 && dB.c < 0)
            ? "LONG"
            : "SHORT"
          : "LONG");
      const rawSym = dB.s || ps || "BTCUSDT";
      const autoLev = dB.l || inferLeverage(sB, eB, xB, dB.c, feeRatePct);
      res.push({
        openTime: d1,
        closeTime: d2,
        date: d1.slice(0, 10),
        symbol: rawSym === "TCUSDT" ? "BTCUSDT" : rawSym,
        side: sB,
        usedLev: autoLev || defaultLev,
        entry: eB,
        exit: xB,
        pct: dB.c,
        memo: dB.u !== null ? `${dB.u >= 0 ? "+" : ""}${dB.u}U` : "",
      });
      dB = { s: "", l: null, p: [], u: null, c: null, d: null };
    }
  }
  return res;
}

export function parseCandlesCSV(text: string, tf: Timeframe): Candle[] {
  const ls = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const arr: Candle[] = [];
  const barMs = TFM[tf] || 900000;
  for (const line of ls) {
    const p = line.split(",");
    if (p.length < 5) continue;
    const t0 = p[0].trim();
    const tm = /^\d+$/.test(t0) ? (t0.length <= 10 ? Number(t0) * 1000 : Number(t0)) : Date.parse(t0);
    const o = Number(p[1]);
    const h = Number(p[2]);
    const l = Number(p[3]);
    const c = Number(p[4]);
    const v = p[5] ? Number(p[5]) || 0 : 0;
    if (!isNaN(tm) && !isNaN(o) && !isNaN(h) && !isNaN(l) && !isNaN(c)) {
      arr.push({
        time: tm,
        open: o,
        high: h,
        low: l,
        close: c,
        volume: v,
        closeTime: tm + barMs - 1,
      });
    }
  }
  arr.sort((a, b) => a.time - b.time);
  return arr;
}

/** Deterministic PRNG for realistic offline practice candles when live Binance API is unreachable */
export function generateSyntheticCandles(
  symbol: string,
  tf: Timeframe,
  count = 420,
  endTimeMs = Date.now(),
): Candle[] {
  const barMs = TFM[tf] || 900000;
  const seedBase =
    symbol.split("").reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7) +
    TIMEFRAMES.indexOf(tf) * 997;
  let state = (seedBase >>> 0) || 1234567;
  const rand = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0xffffffff;
  };

  const basePriceMap: Record<string, number> = {
    BTCUSDT: 94200,
    ETHUSDT: 3340,
    SOLUSDT: 214,
    XRPUSDT: 2.42,
    DOGEUSDT: 0.36,
    PAXGUSDT: 2745,
  };
  let price = basePriceMap[symbol.toUpperCase()] || 1000;
  const volFactor = Math.sqrt(barMs / 900000) * 0.0052;
  const alignedEnd = Math.floor(endTimeMs / barMs) * barMs;
  const startMs = alignedEnd - (count - 1) * barMs;

  const candles: Candle[] = [];
  let trend = 0;
  for (let i = 0; i < count; i++) {
    if (i % 28 === 0) trend = (rand() - 0.48) * volFactor * 0.55;
    const wave = Math.sin(i / 17) * volFactor * 0.35;
    const shock = (rand() - 0.5) * 2.1 * volFactor;
    const open = price;
    const close = Math.max(open * 0.25, open * (1 + trend + wave + shock));
    const wickUp = rand() * volFactor * 0.9 * Math.max(open, close);
    const wickDn = rand() * volFactor * 0.9 * Math.min(open, close);
    const high = Math.max(open, close) + wickUp;
    const low = Math.max(open * 0.1, Math.min(open, close) - wickDn);
    const volume = (80 + rand() * 340) * (1 + Math.abs(close - open) / (open * volFactor + 1e-6));
    const time = startMs + i * barMs;
    candles.push({
      time,
      open,
      high,
      low,
      close,
      volume,
      closeTime: time + barMs - 1,
    });
    price = close;
  }
  return candles;
}

export function findCandleIndex(candles: Candle[], ms: number | null, maxIdx?: number): number {
  if (!ms || !candles.length) return -1;
  let lo = 0;
  let hi = maxIdx != null ? Math.min(candles.length - 1, Math.max(0, maxIdx)) : candles.length - 1;
  let ans = 0;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (candles[m].time <= ms) {
      ans = m;
      lo = m + 1;
    } else {
      hi = m - 1;
    }
  }
  return ans;
}

export const SAMPLE_PASTE_TEXT = `BTCUSDT Perpetual
2026-12-16 09:15:00  91250.0  93420.0  Long
+475.20 USDT (+23.76%)
BTCUSDT Perpetual
2026-12-17 02:30:00  93800.0  94550.0  Short
-159.90 USDT (-8.00%)
BTCUSDT Perpetual
2026-12-18 14:00:00  92100.0  95200.0  Long
+673.18 USDT (+33.66%)
BTCUSDT Perpetual
2026-12-18 22:45:00  95400.0  93900.0  Short
+314.47 USDT (+15.72%)`;
