import type {
  ActivePosition,
  Candle,
  ChartOverlayPrefs,
  ChartTradeMarker,
  CursorSnapshot,
  DraftDrawing,
  DrawingItem,
  PendingOrder,
  TargetTradeInfo,
  Timeframe,
  TimezoneMode,
  Trade,
} from "./types";
import {
  TFM,
  calcEMA,
  calcLiqPrice,
  calcNetPct,
  calcRiskReward,
  fP,
  fPr,
  findCandleIndex,
  fmtAxisTime,
  fmtFullTime,
  pMs,
} from "./pure";

export const PRICE_AXIS_WIDTH = 112;

export interface RectBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface OrderHitRect {
  idx: number;
  rect: RectBox;
  clr: RectBox | null;
}

export interface RpButtonRects {
  sl: RectBox | null;
  tp: RectBox | null;
  slX: RectBox | null;
  tpX: RectBox | null;
  closeBtn: RectBox | null;
  ords: OrderHitRect[];
  ordSL: RectBox | null;
  ordTP: RectBox | null;
  ordSLX: RectBox | null;
  ordTPX: RectBox | null;
}

export function emptyRpRects(): RpButtonRects {
  return {
    sl: null,
    tp: null,
    slX: null,
    tpX: null,
    closeBtn: null,
    ords: [],
    ordSL: null,
    ordTP: null,
    ordSLX: null,
    ordTPX: null,
  };
}

export interface ChartMetrics {
  W: number;
  H: number;
  pR: number;
  pB: number;
  pT: number;
  pW: number;
  pH: number;
  mnP: number;
  mxP: number;
  mxV: number;
  mx: number;
  xOf: (i: number) => number;
  yOf: (p: number) => number;
  y2P: (y: number) => number;
  x2T: (x: number) => number;
  t2X: (ms: number) => number;
}

export interface ChartDrawContextState {
  candles: Candle[];
  tf: Timeframe;
  tz: TimezoneMode;
  symbol: string;
  cutI: number;
  vS: number;
  vC: number;
  hx: number | null;
  hy: number | null;
  gameMode: boolean;
  reviewPracticing: boolean;
  rpTarget: TargetTradeInfo | null;
  rpPos: ActivePosition | null;
  rpTr: ChartTradeMarker[];
  rpOrds: PendingOrder[];
  rpBal: number;
  liqFloor: number;
  liqPct: number;
  feeRate: number;
  busted: boolean;
  trades: Trade[];
  selTradeIdx: number | null;
  drawings: DrawingItem[];
  draft: DraftDrawing | null;
  hovD: number;
  selD: number;
  hovRp: string | null;
  dragRp: string | null;
  sltpSel: "sl" | "tp" | "ord";
  overlays: ChartOverlayPrefs;
}

export function computeMetrics(width: number, height: number, s: ChartDrawContextState): ChartMetrics {
  const W = Math.max(300, width);
  const H = Math.max(320, height);
  const pR = width < 520 ? 78 : PRICE_AXIS_WIDTH;
  const pB = 26;
  const pT = 18;
  const pW = Math.max(120, W - pR);
  const pH = Math.max(120, H - pT - pB);
  const mx = s.candles.length ? Math.min(s.candles.length - 1, Math.max(0, s.cutI)) : -1;

  let mnP = Infinity;
  let mxP = -Infinity;
  let mxV = 0;

  if (s.candles.length && mx >= 0) {
    const start = Math.max(0, Math.floor(s.vS));
    const end = Math.min(mx, Math.ceil(s.vS + s.vC));
    for (let i = start; i <= end; i++) {
      const c = s.candles[i];
      if (c.low < mnP) mnP = c.low;
      if (c.high > mxP) mxP = c.high;
      if (c.volume > mxV) mxV = c.volume;
    }
  }

  if (!s.gameMode && !s.reviewPracticing && s.rpTarget && s.trades[s.rpTarget.idx]) {
    const t = s.trades[s.rpTarget.idx];
    if (t.entry) {
      mnP = Math.min(mnP, t.entry);
      mxP = Math.max(mxP, t.entry);
    }
    if (t.exit) {
      mnP = Math.min(mnP, t.exit);
      mxP = Math.max(mxP, t.exit);
    }
  }

  if (s.rpPos) {
    mnP = Math.min(mnP, s.rpPos.entry);
    mxP = Math.max(mxP, s.rpPos.entry);
    if (s.rpPos.sl) {
      mnP = Math.min(mnP, s.rpPos.sl);
      mxP = Math.max(mxP, s.rpPos.sl);
    }
    if (s.rpPos.tp) {
      mnP = Math.min(mnP, s.rpPos.tp);
      mxP = Math.max(mxP, s.rpPos.tp);
    }
  }

  if (!isFinite(mnP) || !isFinite(mxP)) {
    mnP = 0;
    mxP = 100;
  }
  const sp = mxP - mnP || mnP * 0.02 || 1;
  mnP -= sp * 0.16;
  mxP += sp * 0.12;

  const sm = s.candles.length >= 2 ? Math.max(1, s.candles[1].time - s.candles[0].time) : TFM[s.tf] || 900000;
  const xOf = (i: number) => ((i - s.vS + 0.5) / Math.max(1, s.vC)) * pW;
  const yOf = (p: number) => pT + (1 - (p - mnP) / (mxP - mnP || 1)) * pH;
  const y2P = (y: number) => mxP - ((y - pT) / Math.max(1, pH)) * (mxP - mnP);
  const x2T = (x: number) => {
    if (!s.candles.length) return Date.now();
    const f = s.vS + (x / Math.max(1, pW)) * s.vC - 0.5;
    if (f <= 0) return s.candles[0].time + f * sm;
    if (f >= s.candles.length - 1) return s.candles[s.candles.length - 1].time + (f - (s.candles.length - 1)) * sm;
    const i0 = Math.floor(f);
    return s.candles[i0].time + (f - i0) * (s.candles[i0 + 1].time - s.candles[i0].time);
  };
  const t2X = (ms: number) => {
    if (!s.candles.length) return 0;
    if (ms <= s.candles[0].time) return xOf((ms - s.candles[0].time) / sm);
    const l = s.candles.length - 1;
    if (ms >= s.candles[l].time) return xOf(l + (ms - s.candles[l].time) / sm);
    let lo = 0;
    let hi = l;
    let i0 = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (s.candles[mid].time <= ms) {
        i0 = mid;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    return xOf(i0 + (ms - s.candles[i0].time) / Math.max(1, s.candles[i0 + 1].time - s.candles[i0].time));
  };

  return { W, H, pR, pB, pT, pW, pH, mnP, mxP, mxV, mx, xOf, yOf, y2P, x2T, t2X };
}

export function inRect(x: number, y: number, r: RectBox | null): boolean {
  return !!(r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
}

function dSeg(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (!dx && !dy) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export function hitDrawingDetail(
  mx: number,
  my: number,
  m: ChartMetrics,
  drawings: DrawingItem[],
  symbol: string,
): { idx: number; part: "body" | "p1" | "p2" | "dp" | "c12" | "c21" } | null {
  for (let i = drawings.length - 1; i >= 0; i--) {
    const d = drawings[i];
    if (d.symbol !== symbol) continue;
    if (d.type === "hline" && d.price != null && Math.abs(my - m.yOf(d.price)) <= 8) {
      return { idx: i, part: "body" };
    }
    if (d.type === "line" && d.t1 != null && d.p1 != null && d.t2 != null && d.p2 != null) {
      const x1 = m.t2X(d.t1);
      const y1 = m.yOf(d.p1);
      const x2 = m.t2X(d.t2);
      const y2 = m.yOf(d.p2);
      if (Math.hypot(mx - x1, my - y1) <= 9) return { idx: i, part: "p1" };
      if (Math.hypot(mx - x2, my - y2) <= 9) return { idx: i, part: "p2" };
      if (dSeg(mx, my, x1, y1, x2, y2) <= 8) return { idx: i, part: "body" };
    }
    if (d.type === "channel" && d.t1 != null && d.p1 != null && d.t2 != null && d.p2 != null) {
      const cx1 = m.t2X(d.t1);
      const cy1 = m.yOf(d.p1);
      const cx2 = m.t2X(d.t2);
      const cy2 = m.yOf(d.p2);
      const cy1b = m.yOf(d.p1 + (d.dp || 0));
      const cy2b = m.yOf(d.p2 + (d.dp || 0));
      if (Math.hypot(mx - cx1, my - cy1) <= 9) return { idx: i, part: "p1" };
      if (Math.hypot(mx - cx2, my - cy2) <= 9) return { idx: i, part: "p2" };
      if (dSeg(mx, my, cx1, cy1b, cx2, cy2b) <= 8) return { idx: i, part: "dp" };
      if (dSeg(mx, my, cx1, cy1, cx2, cy2) <= 8) return { idx: i, part: "body" };
    }
    if (d.type === "rect" && d.t1 != null && d.p1 != null && d.t2 != null && d.p2 != null) {
      const rx1 = m.t2X(d.t1);
      const ry1 = m.yOf(d.p1);
      const rx2 = m.t2X(d.t2);
      const ry2 = m.yOf(d.p2);
      if (Math.hypot(mx - rx1, my - ry1) <= 9) return { idx: i, part: "p1" };
      if (Math.hypot(mx - rx2, my - ry2) <= 9) return { idx: i, part: "p2" };
      if (Math.hypot(mx - rx1, my - ry2) <= 9) return { idx: i, part: "c12" };
      if (Math.hypot(mx - rx2, my - ry1) <= 9) return { idx: i, part: "c21" };
      const lx = Math.min(rx1, rx2);
      const rx = Math.max(rx1, rx2);
      const ty = Math.min(ry1, ry2);
      const by = Math.max(ry1, ry2);
      if (mx >= lx - 6 && mx <= rx + 6 && my >= ty - 6 && my <= by + 6) return { idx: i, part: "body" };
    }
  }
  return null;
}

export function hitRpControl(
  mx: number,
  my: number,
  m: ChartMetrics,
  rects: RpButtonRects,
  rpPos: ActivePosition | null,
  rpOrds: PendingOrder[],
): string | null {
  if (inRect(mx, my, rects.closeBtn)) return "close_pos";
  if (inRect(mx, my, rects.ordTPX)) return "ord_tp_clear";
  if (inRect(mx, my, rects.ordSLX)) return "ord_sl_clear";
  if (inRect(mx, my, rects.ordTP)) return "ord_tp";
  if (inRect(mx, my, rects.ordSL)) return "ord_sl";
  for (let oi = rects.ords.length - 1; oi >= 0; oi--) {
    const ob = rects.ords[oi];
    if (inRect(mx, my, ob.clr)) return `ord_clear:${ob.idx}`;
    if (inRect(mx, my, ob.rect)) return `ord:${ob.idx}`;
  }
  if (!rpPos && rpOrds.length) {
    const lo = rpOrds[rpOrds.length - 1];
    if (lo.tp && Math.abs(my - m.yOf(lo.tp)) <= 7) return "ord_tp";
    if (lo.sl && Math.abs(my - m.yOf(lo.sl)) <= 7) return "ord_sl";
    for (let ok = 0; ok < rpOrds.length; ok++) {
      if (Math.abs(my - m.yOf(rpOrds[ok].price)) <= 7) return `ord:${ok}`;
    }
  }
  if (!rpPos) return null;
  if (inRect(mx, my, rects.slX)) return "sl_clear";
  if (inRect(mx, my, rects.tpX)) return "tp_clear";
  if (inRect(mx, my, rects.sl)) return "sl";
  if (inRect(mx, my, rects.tp)) return "tp";
  if (rpPos.sl && Math.abs(my - m.yOf(rpPos.sl)) <= 8) return "sl";
  if (rpPos.tp && Math.abs(my - m.yOf(rpPos.tp)) <= 8) return "tp";
  if (Math.abs(my - m.yOf(rpPos.entry)) <= 8) return "entry";
  return null;
}

function pill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  bg: string,
  bd: string | null,
  lw = 1,
) {
  ctx.save();
  ctx.fillStyle = bg;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
  ctx.fill();
  if (bd) {
    ctx.strokeStyle = bd;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
  ctx.restore();
}

function drawAxisTag(
  ctx: CanvasRenderingContext2D,
  pW: number,
  y: number,
  pR: number,
  tx: string,
  bg: string,
) {
  ctx.save();
  ctx.fillStyle = bg;
  ctx.fillRect(pW + 2, y - 10, pR - 4, 20);
  ctx.fillStyle = "#fff";
  ctx.font = "bold 10.5px 'JetBrains Mono', monospace";
  ctx.textAlign = "left";
  ctx.fillText(tx, pW + 6, y + 3.5, pR - 10);
  ctx.restore();
}

function overlapsBox(a: RectBox, b: RectBox, pad = 2): boolean {
  return a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y;
}

function resolveLabelY(
  x: number,
  w: number,
  h: number,
  prefY: number,
  preferUp: boolean,
  minY: number,
  maxY: number,
  boxes: RectBox[],
  altY?: number,
): number {
  const hiY = Math.max(minY, maxY - h);
  const tryDir = (startY: number, up: boolean) => {
    let y = Math.max(minY, Math.min(hiY, startY));
    for (let pass = 0; pass < 12; pass++) {
      const cand: RectBox = { x, y, w, h };
      let hit: RectBox | null = null;
      for (const bx of boxes) {
        if (overlapsBox(cand, bx, 3)) {
          hit = bx;
          break;
        }
      }
      if (!hit) return { y, ok: true };
      const nextY = up ? hit.y - h - 4 : hit.y + hit.h + 4;
      if (nextY < minY || nextY > hiY) return { y, ok: false };
      y = nextY;
    }
    return { y, ok: false };
  };
  const first = tryDir(prefY, preferUp);
  if (first.ok) return first.y;
  if (altY != null) {
    const second = tryDir(altY, !preferUp);
    if (second.ok) return second.y;
  }
  const third = tryDir(prefY, !preferUp);
  if (third.ok) return third.y;
  return Math.max(minY, Math.min(hiY, prefY));
}

function drawDrawingItem(
  ctx: CanvasRenderingContext2D,
  d: DrawingItem,
  m: ChartMetrics,
  hi: boolean,
  pv: boolean,
  isSel: boolean,
) {
  ctx.save();
  ctx.strokeStyle = hi || isSel ? "#fff" : d.color;
  ctx.lineWidth = hi || isSel ? 2.4 : 1.7;
  if (pv) ctx.setLineDash([4, 4]);

  if (d.type === "hline" && d.price != null) {
    const y = m.yOf(d.price);
    if (y >= m.pT && y <= m.pT + m.pH) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(m.pW, y);
      ctx.stroke();
      if (hi || isSel) {
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc(m.pW * 0.5, y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      drawAxisTag(ctx, m.pW, y, m.pR, fPr(d.price), hi || isSel ? "#2563eb" : "#27272a");
    }
  } else if (d.type === "line" && d.t1 != null && d.p1 != null && d.t2 != null && d.p2 != null) {
    const x1 = m.t2X(d.t1);
    const y1 = m.yOf(d.p1);
    const x2 = m.t2X(d.t2);
    const y2 = m.yOf(d.p2);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.fillStyle = hi || isSel ? "#fff" : d.color;
    ctx.beginPath();
    ctx.arc(x1, y1, hi || isSel ? 5 : 3.5, 0, Math.PI * 2);
    ctx.arc(x2, y2, hi || isSel ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (d.type === "channel" && d.t1 != null && d.p1 != null && d.t2 != null && d.p2 != null) {
    const cx1 = m.t2X(d.t1);
    const cy1 = m.yOf(d.p1);
    const cx2 = m.t2X(d.t2);
    const cy2 = m.yOf(d.p2);
    const cy1b = m.yOf(d.p1 + (d.dp || 0));
    const cy2b = m.yOf(d.p2 + (d.dp || 0));
    ctx.save();
    ctx.globalAlpha = hi || isSel ? 0.2 : 0.11;
    ctx.fillStyle = d.color;
    ctx.beginPath();
    ctx.moveTo(cx1, cy1);
    ctx.lineTo(cx2, cy2);
    ctx.lineTo(cx2, cy2b);
    ctx.lineTo(cx1, cy1b);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    ctx.moveTo(cx1, cy1);
    ctx.lineTo(cx2, cy2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx1, cy1b);
    ctx.lineTo(cx2, cy2b);
    ctx.stroke();

    ctx.save();
    ctx.setLineDash([3, 4]);
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx1, (cy1 + cy1b) / 2);
    ctx.lineTo(cx2, (cy2 + cy2b) / 2);
    ctx.stroke();
    ctx.restore();

    if (hi || isSel) {
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(cx1, cy1, 5, 0, Math.PI * 2);
      ctx.arc(cx2, cy2, 5, 0, Math.PI * 2);
      ctx.arc((cx1 + cx2) / 2, (cy1b + cy2b) / 2, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (d.type === "rect" && d.t1 != null && d.p1 != null && d.t2 != null && d.p2 != null) {
    const rx1 = m.t2X(d.t1);
    const ry1 = m.yOf(d.p1);
    const rx2 = m.t2X(d.t2);
    const ry2 = m.yOf(d.p2);
    const lx = Math.min(rx1, rx2);
    const ty = Math.min(ry1, ry2);
    const rw = Math.abs(rx2 - rx1);
    const rh = Math.abs(ry2 - ry1);
    ctx.save();
    ctx.globalAlpha = hi || isSel ? 0.25 : 0.16;
    ctx.fillStyle = d.color;
    ctx.fillRect(lx, ty, rw, rh);
    ctx.restore();
    ctx.strokeRect(lx, ty, rw, rh);
    if (hi || isSel) {
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(rx1, ry1, 4.5, 0, Math.PI * 2);
      ctx.arc(rx2, ry2, 4.5, 0, Math.PI * 2);
      ctx.arc(rx1, ry2, 4.5, 0, Math.PI * 2);
      ctx.arc(rx2, ry1, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawTradeOverlay(
  ctx: CanvasRenderingContext2D,
  s: ChartDrawContextState,
  m: ChartMetrics,
  cw: number,
  i1: number,
  i2: number,
  ep: number,
  xp: number,
  pct: number,
  sd: "LONG" | "SHORT",
  lv: number,
  isS: boolean,
  liveO: boolean,
  isPast: boolean,
  rsn: string | undefined,
  labelBoxes: RectBox[],
) {
  const x1 = m.xOf(i1);
  const x2 = m.xOf(i2);
  if (Math.max(x1, x2) < -80 || Math.min(x1, x2) > m.pW + 80) return;

  const y1 = m.yOf(ep);
  const y2 = m.yOf(xp);
  const win = pct >= 0;
  const lg = sd === "LONG";
  const isLiq = rsn === "강제청산" || pct <= -99.9;
  const ec = isPast ? (lg ? "#c084fc" : "#f472b6") : lg ? "#38bdf8" : "#fb923c";
  const xc = isLiq ? "#ef4444" : win ? "#00c087" : "#ff495f";

  ctx.save();
  if (!isS && s.overlays.showAllRealTrades) ctx.globalAlpha = 0.55;

  const halfW = Math.max(4, cw * 0.5);
  const boxLeft = Math.min(x1, x2) - halfW;
  const boxRight = Math.max(x1, x2) + halfW;
  const boxW = Math.max(8, boxRight - boxLeft);
  const rawH = Math.abs(y2 - y1);
  const boxTop = rawH < 4 ? (y1 + y2) * 0.5 - 2 : Math.min(y1, y2);
  const boxH = Math.max(4, rawH);

  ctx.fillStyle = isPast
    ? win
      ? "rgba(0, 192, 135, 0.11)"
      : "rgba(255, 73, 95, 0.11)"
    : win
      ? "rgba(0, 192, 135, 0.16)"
      : "rgba(255, 73, 95, 0.16)";
  ctx.strokeStyle = isPast
    ? win
      ? "rgba(110, 231, 183, 0.48)"
      : "rgba(253, 164, 175, 0.48)"
    : win
      ? "rgba(110, 231, 183, 0.72)"
      : "rgba(253, 164, 175, 0.72)";
  ctx.lineWidth = isS ? 1 : 0.7;
  ctx.fillRect(boxLeft, boxTop, boxW, boxH);
  ctx.strokeRect(boxLeft, boxTop, boxW, boxH);

  if (isS && liveO && !isPast) {
    if (ep >= m.mnP && ep <= m.mxP) {
      ctx.strokeStyle = lg ? "rgba(125, 211, 252, 0.9)" : "rgba(253, 186, 116, 0.9)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, y1);
      ctx.lineTo(m.pW, y1);
      ctx.stroke();
      drawAxisTag(ctx, m.pW, y1, m.pR, `진입 ${fPr(ep)}`, lg ? "#0284c7" : "#c2410c");
    }
    if (lv >= 1) {
      const lp = calcLiqPrice(sd, ep, lv, s.rpBal, s.gameMode ? s.liqFloor : 0, s.feeRate);
      if (lp > 0 && lp >= m.mnP && lp <= m.mxP) {
        const yL = m.yOf(lp);
        ctx.save();
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = "rgba(252, 165, 165, 0.6)";
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(0, yL);
        ctx.lineTo(m.pW, yL);
        ctx.stroke();
        ctx.restore();
        drawAxisTag(ctx, m.pW, yL, m.pR, `청산 ${fPr(lp)}`, "#7f1d1d");
      }
    }
  }

  if (!liveO && (i1 !== i2 || Math.abs(y2 - y1) > 2)) {
    ctx.strokeStyle = win ? "rgba(110, 231, 183, 0.68)" : "rgba(253, 164, 175, 0.68)";
    ctx.lineWidth = isS ? 1.25 : 0.8;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  // Entry dot
  ctx.strokeStyle = ec;
  ctx.lineWidth = isS ? 1.6 : 1.1;
  ctx.beginPath();
  ctx.moveTo(x1 - 8, y1);
  ctx.lineTo(x1 + 8, y1);
  ctx.stroke();
  ctx.fillStyle = ec;
  ctx.beginPath();
  ctx.arc(x1, y1, isS ? 4.8 : 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(x1, y1, isS ? 2.1 : 1.4, 0, Math.PI * 2);
  ctx.fill();
  labelBoxes.push({ x: x1 - 9, y: y1 - 8, w: 18, h: 16 });

  const bar1 = s.candles[i1];
  if (x1 >= -30 && x1 <= m.pW + 30) {
    const yArrow = lg
      ? Math.min(m.pT + m.pH - 18, (bar1 ? m.yOf(bar1.low) : y1) + 17)
      : Math.max(m.pT + 18, (bar1 ? m.yOf(bar1.high) : y1) - 17);
    ctx.save();
    ctx.fillStyle = ec;
    ctx.strokeStyle = "#000";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    if (lg) {
      ctx.moveTo(x1, yArrow - 8);
      ctx.lineTo(x1 - 5.5, yArrow);
      ctx.lineTo(x1 - 2, yArrow);
      ctx.lineTo(x1 - 2, yArrow + 6);
      ctx.lineTo(x1 + 2, yArrow + 6);
      ctx.lineTo(x1 + 2, yArrow);
      ctx.lineTo(x1 + 5.5, yArrow);
    } else {
      ctx.moveTo(x1, yArrow + 8);
      ctx.lineTo(x1 - 5.5, yArrow);
      ctx.lineTo(x1 - 2, yArrow);
      ctx.lineTo(x1 - 2, yArrow - 6);
      ctx.lineTo(x1 + 2, yArrow - 6);
      ctx.lineTo(x1 + 2, yArrow);
      ctx.lineTo(x1 + 5.5, yArrow);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    labelBoxes.push({ x: x1 - 7, y: yArrow - 9, w: 14, h: 18 });

    if (isS) {
      const dTxt = `${isPast ? "과거" : "연습"}${lg ? "롱" : "숏"} ${fPr(ep)}`;
      ctx.font = "bold 10px sans-serif";
      const dW = ctx.measureText(dTxt).width + 8;
      const dH = 15;
      const dX = Math.max(4, Math.min(m.pW - dW - 4, x1 - dW / 2));
      const dPrefY = lg ? yArrow + 8 : yArrow - 8 - dH;
      const dAltY = lg ? (bar1 ? m.yOf(bar1.high) : y1) - 24 : (bar1 ? m.yOf(bar1.low) : y1) + 10;
      const dYBox = resolveLabelY(dX, dW, dH, dPrefY, !lg, m.pT + 4, m.pT + m.pH - 4, labelBoxes, dAltY);
      labelBoxes.push({ x: dX, y: dYBox, w: dW, h: dH });
      ctx.textAlign = "center";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(0,0,0,0.92)";
      ctx.strokeText(dTxt, dX + dW / 2, dYBox + 11);
      ctx.fillStyle = ec;
      ctx.fillText(dTxt, dX + dW / 2, dYBox + 11);
    }
    ctx.restore();
  }

  if (!liveO) {
    ctx.save();
    ctx.strokeStyle = xc;
    ctx.lineWidth = isS ? 1.5 : 1.1;
    ctx.beginPath();
    ctx.moveTo(x2 - 8, y2);
    ctx.lineTo(x2 + 8, y2);
    ctx.stroke();
    if (win) {
      const rD = isS ? 5.6 : 4;
      ctx.fillStyle = "#00c087";
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x2, y2 - rD);
      ctx.lineTo(x2 + rD, y2);
      ctx.lineTo(x2, y2 + rD);
      ctx.lineTo(x2 - rD, y2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      const rX = isS ? 5 : 3.6;
      ctx.fillStyle = "#e11d48";
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 1.1;
      ctx.fillRect(x2 - rX, y2 - rX, rX * 2, rX * 2);
      ctx.strokeRect(x2 - rX, y2 - rX, rX * 2, rX * 2);
      ctx.beginPath();
      ctx.moveTo(x2 - rX * 0.55, y2 - rX * 0.55);
      ctx.lineTo(x2 + rX * 0.55, y2 + rX * 0.55);
      ctx.moveTo(x2 + rX * 0.55, y2 - rX * 0.55);
      ctx.lineTo(x2 - rX * 0.55, y2 + rX * 0.55);
      ctx.stroke();
    }
    ctx.restore();
    labelBoxes.push({ x: x2 - 9, y: y2 - 8, w: 18, h: 16 });

    const bar2 = s.candles[i2];
    if (bar2 && x2 >= -40 && x2 <= m.pW + 40) {
      const kindTxt = isLiq ? "청산 " : win ? "익절 " : "손절 ";
      const sTxt = isS ? `${kindTxt}${fP(pct)}` : `${win ? "+" : ""}${fP(pct).replace("+", "")}`;
      const moveUp = Math.abs(xp - ep) < 1e-12 ? lg : xp > ep;
      const placeAbove = i1 === i2 ? lg : moveUp;
      const bar2HighY = Math.min(m.yOf(bar2.high), y2);
      const bar2LowY = Math.max(m.yOf(bar2.low), y2);
      ctx.save();
      ctx.font = isS ? "bold 10.5px sans-serif" : "bold 10px sans-serif";
      const bh = isS ? 18 : 14;
      const bw = ctx.measureText(sTxt).width + (isS ? 12 : 6);
      const bx = Math.max(4, Math.min(m.pW - bw - 4, x2 - bw / 2));
      const prefY = placeAbove ? bar2HighY - bh - 6 : bar2LowY + 10;
      const altY = placeAbove ? bar2LowY + 10 : bar2HighY - bh - 6;
      const ly = resolveLabelY(bx, bw, bh, prefY, placeAbove, m.pT + 4, m.pT + m.pH - 4, labelBoxes, altY);
      labelBoxes.push({ x: bx, y: ly, w: bw, h: bh });
      if (isS) {
        const bg = isLiq ? "rgba(127,29,29,0.95)" : win ? "rgba(4,47,36,0.95)" : "rgba(60,12,24,0.95)";
        const bd = isLiq ? "#ef4444" : win ? "#00c087" : "#ff495f";
        pill(ctx, bx, ly, bw, bh, 4, bg, bd, 1);
        ctx.fillStyle = isLiq ? "#fecaca" : win ? "#6ee7b7" : "#fda4af";
        ctx.textAlign = "center";
        ctx.fillText(sTxt, bx + bw / 2, ly + 12.5);
      } else {
        ctx.textAlign = "center";
        ctx.lineWidth = 3;
        ctx.strokeStyle = "rgba(0,0,0,.9)";
        ctx.strokeText(sTxt, bx + bw / 2, ly + 11);
        ctx.fillStyle = isLiq ? "#fca5a5" : win ? "#5eead4" : "#fda4af";
        ctx.fillText(sTxt, bx + bw / 2, ly + 11);
      }
      ctx.restore();
    }
  }
  ctx.restore();
}

function placeBtnY(rawY: number, usedYs: number[], minY: number, maxY: number): number {
  let y = Math.max(minY, Math.min(maxY, rawY));
  for (let pass = 0; pass < 6; pass++) {
    let hit = false;
    for (const uy of usedYs) {
      if (Math.abs(y - uy) < 28) {
        hit = true;
        if (y - 29 >= minY) y -= 29;
        else y = Math.min(maxY, uy + 29);
      }
    }
    if (!hit) break;
  }
  usedYs.push(y);
  return y;
}

function drawSLTPBtn(
  ctx: CanvasRenderingContext2D,
  m: ChartMetrics,
  y: number,
  txt: string,
  bg: string,
  bd: string,
  tc: string,
  hi: boolean,
  hasClear: boolean,
): { rect: RectBox; clr: RectBox | null } {
  ctx.save();
  ctx.font = "bold 11px 'Noto Sans KR', sans-serif";
  const h = 24;
  const cw = hasClear ? 20 : 0;
  const w = ctx.measureText(txt).width + 16 + cw;
  const x = Math.max(8, m.pW - w - 8);
  const maxY = m.pT + m.pH - h - 6;
  const yy = Math.max(m.pT + 4, Math.min(maxY, y - h / 2));
  pill(ctx, x, yy, w, h, 5, bg, hi ? "#fff" : bd, hi ? 1.8 : 1.1);
  ctx.fillStyle = tc;
  ctx.textAlign = "left";
  ctx.fillText(txt, x + 8, yy + 15.5);
  let clrRect: RectBox | null = null;
  if (hasClear) {
    const cx = x + w - cw;
    ctx.strokeStyle = "rgba(255,255,255,.18)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, yy + 4);
    ctx.lineTo(cx, yy + h - 4);
    ctx.stroke();
    ctx.fillStyle = "#e4e4e7";
    ctx.textAlign = "center";
    ctx.fillText("×", cx + cw / 2, yy + 15.5);
    clrRect = { x: cx, y: yy, w: cw, h };
  }
  ctx.restore();
  return { rect: { x, y: yy, w, h }, clr: clrRect };
}

function drawEMALine(
  ctx: CanvasRenderingContext2D,
  ema: Array<number | null>,
  m: ChartMetrics,
  sI: number,
  eI: number,
  step: number,
  color: string,
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  let started = false;
  for (let i = sI; i <= eI; i += step) {
    const val = ema[i];
    if (val == null || !isFinite(val)) continue;
    const x = m.xOf(i);
    const y = m.yOf(val);
    if (!started) {
      ctx.moveTo(x, y);
      started = true;
    } else {
      ctx.lineTo(x, y);
    }
  }
  if (started) ctx.stroke();
  ctx.restore();
}

export function renderChartCanvas(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  s: ChartDrawContextState,
): { rects: RpButtonRects; cursor: CursorSnapshot; metrics: ChartMetrics } {
  const rects = emptyRpRects();
  const m = computeMetrics(width, height, s);
  const dpr = window.devicePixelRatio || 1;
  if (canvas.width !== Math.round(m.W * dpr) || canvas.height !== Math.round(m.H * dpr)) {
    canvas.width = Math.round(m.W * dpr);
    canvas.height = Math.round(m.H * dpr);
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return { rects, cursor: { ms: null, price: null, inCandles: false }, metrics: m };

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#08080b";
  ctx.fillRect(0, 0, m.W, m.H);

  if (!s.candles.length) {
    return { rects, cursor: { ms: null, price: null, inCandles: false }, metrics: m };
  }

  const sI = Math.max(0, Math.floor(s.vS));
  const eI = Math.min(m.mx, Math.ceil(s.vS + s.vC));
  const slot = m.pW / Math.max(1, s.vC);
  const cw = slot <= 2.5 ? Math.max(1, slot * 0.8) : Math.max(1.5, Math.min(slot - 1.5, slot * 0.78));
  const vw = slot <= 2.5 ? Math.max(1, slot * 0.9) : Math.max(1.5, Math.min(slot - 1, slot * 0.88));

  // Grid & axes
  ctx.strokeStyle = "#14141b";
  ctx.lineWidth = 1;
  ctx.fillStyle = "#7c7c8b";
  ctx.font = "10.5px 'JetBrains Mono', monospace";
  ctx.textAlign = "left";
  for (let g = 0; g <= 5; g++) {
    const gy = m.pT + (m.pH / 5) * g;
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(m.pW, gy);
    ctx.stroke();
    ctx.fillText(fPr(m.mxP - ((m.mxP - m.mnP) / 5) * g), m.pW + 6, gy + 3.5);
  }

  ctx.textAlign = "center";
  const ts = Math.max(1, Math.ceil(s.vC / (width < 520 ? 4 : 8)));
  for (let ti = sI; ti <= eI; ti += ts) {
    const tx = m.xOf(ti);
    if (tx < 36 || tx > m.pW - 36) continue;
    ctx.beginPath();
    ctx.moveTo(tx, m.pT);
    ctx.lineTo(tx, m.pT + m.pH);
    ctx.stroke();
    ctx.fillText(fmtAxisTime(s.candles[ti].time, s.tf, s.tz), tx, m.H - 8);
  }

  const visN = Math.max(1, eI - sI + 1);
  const maxBars = Math.max(220, Math.floor(m.pW * 0.85));
  const step = visN > maxBars ? Math.ceil(visN / maxBars) : 1;

  // Volume bars
  if (s.overlays.showVolume && m.mxV > 0 && eI >= sI) {
    const vhM = Math.floor(m.pH * 0.17);
    const vb = m.pT + m.pH;
    for (let vi = sI; vi <= eI; vi += step) {
      const vEnd = Math.min(eI, vi + step - 1);
      let mxBv = 0;
      const vBull = s.candles[vEnd].close >= s.candles[vi].open;
      for (let vk = vi; vk <= vEnd; vk++) {
        if (s.candles[vk].volume > mxBv) mxBv = s.candles[vk].volume;
      }
      if (!mxBv) continue;
      const vh = Math.max(1, (mxBv / m.mxV) * vhM);
      const bxV = step === 1 ? m.xOf(vi) : m.xOf((vi + vEnd) * 0.5);
      const bwV = step === 1 ? vw : Math.max(1.2, Math.min(m.pW, (vEnd - vi + 1) * slot * 0.88));
      ctx.fillStyle = vBull ? "rgba(0,192,135,0.22)" : "rgba(255,73,95,0.22)";
      ctx.fillRect(bxV - bwV / 2, vb - vh, bwV, vh);
    }
  }

  // Candlesticks
  const hasTarget = !!(s.rpTarget && s.trades[s.rpTarget.idx]);
  const entryIdx = hasTarget && s.rpTarget ? s.rpTarget.openIdx : -1;
  if (eI >= sI) {
    for (let ci = sI; ci <= eI; ci += step) {
      const cEnd = Math.min(eI, ci + step - 1);
      const bOpen = s.candles[ci].open;
      const bClose = s.candles[cEnd].close;
      let bHigh = -Infinity;
      let bLow = Infinity;
      let hasEnt = false;
      for (let ck = ci; ck <= cEnd; ck++) {
        if (s.candles[ck].high > bHigh) bHigh = s.candles[ck].high;
        if (s.candles[ck].low < bLow) bLow = s.candles[ck].low;
        if (!s.gameMode && !s.reviewPracticing && hasTarget && ck === entryIdx) hasEnt = true;
      }
      const cx = step === 1 ? m.xOf(ci) : m.xOf((ci + cEnd) * 0.5);
      const bwC = step === 1 ? cw : Math.max(1.2, Math.min(m.pW, (cEnd - ci + 1) * slot * 0.88));
      const bull = bClose >= bOpen;
      const colC = hasEnt ? (bull ? "#a3e635" : "#fda4af") : bull ? "#00c087" : "#ff495f";
      const bodyY = m.yOf(Math.max(bOpen, bClose));
      const bodyH = Math.max(1.4, m.yOf(Math.min(bOpen, bClose)) - bodyY);
      ctx.strokeStyle = colC;
      ctx.fillStyle = colC;
      ctx.lineWidth = hasEnt ? 1.8 : bwC > 14 ? 1.5 : 1.1;
      ctx.beginPath();
      ctx.moveTo(cx, m.yOf(bHigh));
      ctx.lineTo(cx, m.yOf(bLow));
      ctx.stroke();
      ctx.fillRect(cx - bwC / 2, bodyY, bwC, bodyH);
      if (hasEnt) {
        ctx.save();
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 1.2;
        ctx.strokeRect(cx - bwC / 2 - 0.5, bodyY - 0.5, bwC + 1, bodyH + 1);
        ctx.restore();
      }
    }
  }


  const labelBoxes: RectBox[] = [];

  // Past real trades overlay
  if (!s.gameMode && !s.reviewPracticing) {
    const ord: Array<{ t: Trade; i: number; s: boolean }> = [];
    s.trades.forEach((t, i) => {
      if (!s.overlays.showAllRealTrades && i !== s.selTradeIdx) return;
      if (i !== s.selTradeIdx) ord.push({ t, i, s: false });
    });
    if (s.selTradeIdx !== null && s.trades[s.selTradeIdx]) {
      ord.push({ t: s.trades[s.selTradeIdx], i: s.selTradeIdx, s: true });
    }
    for (const o of ord) {
      const tsSym = (o.t.symbol || "").toUpperCase();
      if (tsSym && s.symbol && tsSym !== s.symbol && !(tsSym === "TCUSDT" && s.symbol === "BTCUSDT")) continue;
      const i1 = findCandleIndex(s.candles, pMs(o.t.openTime || o.t.date, s.tz));
      const i2 = findCandleIndex(s.candles, pMs(o.t.closeTime || o.t.openTime || o.t.date, s.tz));
      if (i1 >= 0 && i1 <= m.mx && i2 >= 0) {
        const futureExit = i2 > m.mx;
        drawTradeOverlay(
          ctx,
          s,
          m,
          cw,
          i1,
          futureExit ? i1 : i2,
          o.t.entry || s.candles[i1].close,
          o.t.exit || s.candles[Math.min(i2, m.mx)].close,
          o.t.pct,
          o.t.side,
          o.t.usedLev || 1,
          o.s,
          futureExit,
          true,
          undefined,
          labelBoxes,
        );
      }
    }
  }

  // Drawings
  for (let di = 0; di < s.drawings.length; di++) {
    if (s.drawings[di].symbol === s.symbol) {
      drawDrawingItem(ctx, s.drawings[di], m, di === s.hovD, false, di === s.selD);
    }
  }

  // Draft preview
  if (s.draft && s.hx !== null && s.hy !== null) {
    const ct = m.x2T(Math.min(m.pW, Math.max(0, s.hx)));
    const cp = m.y2P(Math.min(m.pT + m.pH, Math.max(m.pT, s.hy)));
    if (s.draft.type === "line" || s.draft.type === "rect") {
      drawDrawingItem(ctx, { type: s.draft.type, color: s.draft.color, t1: s.draft.t1, p1: s.draft.p1, t2: ct, p2: cp }, m, false, true, false);
    } else if (s.draft.type === "channel") {
      if (s.draft.step === 1) {
        drawDrawingItem(ctx, { type: "line", color: s.draft.color, t1: s.draft.t1, p1: s.draft.p1, t2: ct, p2: cp }, m, false, true, false);
      } else {
        const dt = (s.draft.t2 || 0) - s.draft.t1;
        const bp = dt ? s.draft.p1 + (((s.draft.p2 || 0) - s.draft.p1) / dt) * (ct - s.draft.t1) : s.draft.p1;
        drawDrawingItem(
          ctx,
          { type: "channel", color: s.draft.color, t1: s.draft.t1, p1: s.draft.p1, t2: s.draft.t2, p2: s.draft.p2, dp: cp - bp },
          m,
          false,
          true,
          false,
        );
      }
    }
  }

  // Practice trade markers
  s.rpTr.forEach((trItem, ri) => {
    if (trItem.closeIdx <= m.mx) {
      drawTradeOverlay(
        ctx,
        s,
        m,
        cw,
        trItem.openIdx,
        trItem.closeIdx,
        trItem.entry,
        trItem.exit,
        trItem.pct,
        trItem.side,
        trItem.usedLev,
        ri === s.rpTr.length - 1 && !s.rpPos,
        false,
        false,
        trItem.reason,
        labelBoxes,
      );
    }
  });

  // Pending limit orders & SL/TP controls
  const usedYs: number[] = [];
  const minBY = m.pT + 16;
  const maxBY = m.pT + m.pH - 22;

  if (!s.rpPos && s.rpOrds.length) {
    s.rpOrds.forEach((ord, oi) => {
      const yO = m.yOf(ord.price);
      const isL = ord.side === "LONG";
      const oc = isL ? "#38bdf8" : "#fb923c";
      const bgO = isL ? "rgba(8,26,38,0.94)" : "rgba(36,20,8,0.94)";
      const hiO = s.hovRp === `ord:${oi}` || s.dragRp === `ord:${oi}` || (s.sltpSel === "ord" && oi === s.rpOrds.length - 1);
      if (yO >= m.pT && yO <= m.pT + m.pH) {
        ctx.save();
        ctx.strokeStyle = hiO ? "#fff" : isL ? "rgba(125,211,252,0.9)" : "rgba(253,186,116,0.9)";
        ctx.lineWidth = hiO ? 1.4 : 0.9;
        ctx.beginPath();
        ctx.moveTo(0, yO);
        ctx.lineTo(m.pW, yO);
        ctx.stroke();
        ctx.restore();
        drawAxisTag(ctx, m.pW, yO, m.pR, `${isL ? "예약롱" : "예약숏"} ${fPr(ord.price)}`, isL ? "#0369a1" : "#c2410c");
      }
      const oRes = drawSLTPBtn(
        ctx,
        m,
        placeBtnY(yO, usedYs, minBY, maxBY),
        `지정가 ${isL ? "롱" : "숏"} ${ord.lev}x · ${fPr(ord.price)}`,
        bgO,
        oc,
        isL ? "#7dd3fc" : "#fdba74",
        hiO,
        true,
      );
      rects.ords.push({ idx: oi, rect: oRes.rect, clr: oRes.clr });
    });

    const lo = s.rpOrds[s.rpOrds.length - 1];
    const yLO = m.yOf(lo.price);
    const rr = calcRiskReward(lo.side, lo.price, lo.sl, lo.tp);
    const rrTxt = rr != null ? ` · R:R 1:${rr.toFixed(2)}` : "";
    const oTpA = s.hovRp === "ord_tp" || s.dragRp === "ord_tp" || s.sltpSel === "tp";
    const oSlA = s.hovRp === "ord_sl" || s.dragRp === "ord_sl" || s.sltpSel === "sl";

    if (lo.tp) {
      const yOT = m.yOf(lo.tp);
      const otpPct = calcNetPct(lo.side, lo.price, lo.tp, lo.lev, s.feeRate);
      if (yOT >= m.pT && yOT <= m.pT + m.pH) {
        ctx.strokeStyle = oTpA ? "#fff" : "rgba(110,231,183,0.92)";
        ctx.lineWidth = oTpA ? 1.4 : 0.9;
        ctx.beginPath();
        ctx.moveTo(0, yOT);
        ctx.lineTo(m.pW, yOT);
        ctx.stroke();
        drawAxisTag(ctx, m.pW, yOT, m.pR, `TP ${fPr(lo.tp)}`, "#059669");
      }
      const res = drawSLTPBtn(ctx, m, placeBtnY(yOT, usedYs, minBY, maxBY), `예약 익절(역스위칭) ${fPr(lo.tp)} (${fP(otpPct)})${rrTxt}`, "rgba(4,28,21,0.95)", "#00c087", "#5eead4", oTpA, true);
      rects.ordTP = res.rect;
      rects.ordTPX = res.clr;
    }

    if (lo.sl) {
      const yOS = m.yOf(lo.sl);
      const oslPct = calcNetPct(lo.side, lo.price, lo.sl, lo.lev, s.feeRate);
      if (yOS >= m.pT && yOS <= m.pT + m.pH) {
        ctx.strokeStyle = oSlA ? "#fff" : "rgba(253,164,175,0.92)";
        ctx.lineWidth = oSlA ? 1.4 : 0.9;
        ctx.beginPath();
        ctx.moveTo(0, yOS);
        ctx.lineTo(m.pW, yOS);
        ctx.stroke();
        drawAxisTag(ctx, m.pW, yOS, m.pR, `SL ${fPr(lo.sl)}`, "#dc2626");
      }
      const res = drawSLTPBtn(ctx, m, placeBtnY(yOS, usedYs, minBY, maxBY), `예약 손절 ${fPr(lo.sl)} (${fP(oslPct)})`, "rgba(30,8,13,0.95)", "#ff495f", "#fda4af", oSlA, true);
      rects.ordSL = res.rect;
      rects.ordSLX = res.clr;
    } else if (!lo.tp) {
      rects.ordSL = drawSLTPBtn(ctx, m, placeBtnY(lo.side === "LONG" ? yLO + 32 : yLO - 32, usedYs, minBY, maxBY), "예약 손절(SL) · Shift+드래그", "rgba(24,8,11,0.88)", "rgba(255,73,95,0.65)", "#fda4af", oSlA, false).rect;
    }
  }

  // Open live position & SL/TP controls
  if (s.rpPos) {
    const cp = s.candles[m.mx].close;
    const livePct = calcNetPct(s.rpPos.side, s.rpPos.entry, cp, s.rpPos.lev, s.feeRate);
    drawTradeOverlay(ctx, s, m, cw, s.rpPos.openIdx, m.mx, s.rpPos.entry, cp, livePct, s.rpPos.side, s.rpPos.lev, true, true, false, undefined, labelBoxes);

    const yC = m.yOf(cp);
    if (yC >= m.pT && yC <= m.pT + m.pH) {
      drawAxisTag(ctx, m.pW, yC, m.pR, fP(livePct), livePct >= 0 ? "#059669" : "#e11d48");
    }

    const yE = m.yOf(s.rpPos.entry);
    const rr = calcRiskReward(s.rpPos.side, s.rpPos.entry, s.rpPos.sl, s.rpPos.tp);
    const rrTxt = rr != null ? ` · R:R 1:${rr.toFixed(2)}` : "";
    const tpA = s.hovRp === "tp" || s.dragRp === "tp" || s.sltpSel === "tp";
    const slA = s.hovRp === "sl" || s.dragRp === "sl" || s.sltpSel === "sl";

    if (s.rpPos.tp) {
      const yT = m.yOf(s.rpPos.tp);
      const tpPct = calcNetPct(s.rpPos.side, s.rpPos.entry, s.rpPos.tp, s.rpPos.lev, s.feeRate);
      if (yT >= m.pT && yT <= m.pT + m.pH) {
        ctx.strokeStyle = tpA ? "#fff" : "rgba(110,231,183,0.92)";
        ctx.lineWidth = tpA ? 1.4 : 0.9;
        ctx.beginPath();
        ctx.moveTo(0, yT);
        ctx.lineTo(m.pW, yT);
        ctx.stroke();
        drawAxisTag(ctx, m.pW, yT, m.pR, `TP ${fPr(s.rpPos.tp)}`, "#059669");
      }
      const res = drawSLTPBtn(ctx, m, placeBtnY(yT, usedYs, minBY, maxBY), `익절(TP) ${fPr(s.rpPos.tp)} (${fP(tpPct)})${rrTxt}`, "rgba(4,28,21,0.95)", "#00c087", "#5eead4", tpA, true);
      rects.tp = res.rect;
      rects.tpX = res.clr;
    } else {
      rects.tp = drawSLTPBtn(ctx, m, placeBtnY(s.rpPos.side === "LONG" ? yE - 32 : yE + 32, usedYs, minBY, maxBY), "익절(TP) 드래그 / Shift+↑↓", "rgba(4,24,18,0.88)", "rgba(0,192,135,0.65)", "#5eead4", tpA, false).rect;
    }

    if (s.rpPos.sl) {
      const yS = m.yOf(s.rpPos.sl);
      const slPct = calcNetPct(s.rpPos.side, s.rpPos.entry, s.rpPos.sl, s.rpPos.lev, s.feeRate);
      if (yS >= m.pT && yS <= m.pT + m.pH) {
        ctx.strokeStyle = slA ? "#fff" : "rgba(253,164,175,0.92)";
        ctx.lineWidth = slA ? 1.4 : 0.9;
        ctx.beginPath();
        ctx.moveTo(0, yS);
        ctx.lineTo(m.pW, yS);
        ctx.stroke();
        drawAxisTag(ctx, m.pW, yS, m.pR, `SL ${fPr(s.rpPos.sl)}`, "#dc2626");
      }
      const res = drawSLTPBtn(ctx, m, placeBtnY(yS, usedYs, minBY, maxBY), `손절(SL) ${fPr(s.rpPos.sl)} (${fP(slPct)})`, "rgba(30,8,13,0.95)", "#ff495f", "#fda4af", slA, true);
      rects.sl = res.rect;
      rects.slX = res.clr;
    } else {
      rects.sl = drawSLTPBtn(ctx, m, placeBtnY(s.rpPos.side === "LONG" ? yE + 32 : yE - 32, usedYs, minBY, maxBY), "손절(SL) 드래그 / Shift+↑↓", "rgba(24,8,11,0.88)", "rgba(255,73,95,0.65)", "#fda4af", slA, false).rect;
    }

    rects.closeBtn = drawSLTPBtn(
      ctx,
      m,
      placeBtnY(yE, usedYs, minBY, maxBY),
      `지금 청산 (${fP(livePct)})`,
      "rgba(36,14,22,0.96)",
      livePct >= 0 ? "#00c087" : "#ff495f",
      livePct >= 0 ? "#5eead4" : "#fda4af",
      s.hovRp === "close_pos",
      false,
    ).rect;
  }

  // Price axis divider
  ctx.strokeStyle = "#24242d";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(m.pW, 0);
  ctx.lineTo(m.pW, m.H);
  ctx.stroke();

  // Crosshair & cursor snapshot
  let cursor: CursorSnapshot = { ms: null, price: null, inCandles: false };
  if (s.hx !== null && s.hy !== null && s.hx >= 0 && s.hx < m.pW && s.hy > m.pT && s.hy < m.pT + m.pH) {
    ctx.save();
    ctx.setLineDash([2, 3]);
    ctx.strokeStyle = "#52525b";
    ctx.beginPath();
    ctx.moveTo(s.hx, m.pT);
    ctx.lineTo(s.hx, m.pT + m.pH);
    ctx.moveTo(0, s.hy);
    ctx.lineTo(m.pW, s.hy);
    ctx.stroke();
    ctx.restore();

    const hi = Math.max(0, Math.min(m.mx, Math.floor(s.vS + (s.hx / m.pW) * s.vC)));
    const hc = s.candles[hi];
    const inCandles = s.hx <= m.xOf(m.mx) + slot * 0.5 && s.hx >= m.xOf(0) - slot * 0.5;
    const crossMs = inCandles ? hc.time : m.x2T(s.hx);
    const crossPrice = m.y2P(s.hy);

    cursor = {
      ms: crossMs,
      price: crossPrice,
      inCandles,
      barOpen: hc.open,
      barHigh: hc.high,
      barLow: hc.low,
      barClose: hc.close,
      barVolume: hc.volume,
    };

    const tTxt = `${fmtFullTime(crossMs, s.tz, false)}${s.tz === "UTC" ? " UTC" : ""}`;
    ctx.save();
    ctx.font = "bold 10px 'JetBrains Mono', monospace";
    const bw = ctx.measureText(tTxt).width + 14;
    const bx = Math.max(2, Math.min(m.pW - bw - 2, s.hx - bw / 2));
    const by = m.pT + m.pH + 2;
    pill(ctx, bx, by, bw, 20, 4, "#27272a", "#52525b", 1);
    ctx.fillStyle = "#f4f4f5";
    ctx.textAlign = "center";
    ctx.fillText(tTxt, bx + bw / 2, by + 13.5);
    ctx.restore();

    drawAxisTag(ctx, m.pW, s.hy, m.pR, fPr(crossPrice), "#27272a");
  } else {
    const lc = s.candles[m.mx];
    cursor = {
      ms: lc.time,
      price: lc.close,
      inCandles: true,
      barOpen: lc.open,
      barHigh: lc.high,
      barLow: lc.low,
      barClose: lc.close,
      barVolume: lc.volume,
    };
  }

  // Bust overlay banner inside canvas
  if (s.busted) {
    const bt = s.gameMode
      ? `강제청산 (시작시드 -${s.liqPct}% 도달) — 우측 '새 도전' 또는 R키로 재시작`
      : `강제청산 (원금 -${s.liqPct}% 도달) — W키 재연습 또는 ←/→ 이동`;
    ctx.save();
    ctx.font = "bold 12px 'Noto Sans KR', sans-serif";
    const bw = Math.min(m.pW - 16, ctx.measureText(bt).width + 26);
    const bx = Math.max(8, (m.pW - bw) / 2);
    pill(ctx, bx, m.pT + 14, bw, 28, 7, "rgba(69,10,18,0.95)", "#ff495f", 1.4);
    ctx.fillStyle = "#fecaca";
    ctx.textAlign = "center";
    ctx.fillText(bt, bx + bw / 2, m.pT + 32, bw - 12);
    ctx.restore();
  }

  return { rects, cursor, metrics: m };
}
