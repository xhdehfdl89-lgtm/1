import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PanelLeft, PanelRight } from "lucide-react";
import type {
  ActivePosition,
  AppPersistedState,
  ChartOverlayPrefs,
  CursorSnapshot,
  DataSourceKind,
  DraftDrawing,
  DrawingItem,
  DrawTool,
  GamePeriod,
  ListMode,
  PendingOrder,
  PracticeArchive,
  PracticeRecord,
  Side,
  TargetTradeInfo,
  Timeframe,
  TimezoneMode,
  TpFilter,
  Trade,
} from "./engine/types";
import {
  CHAL_MIN_TRADES,
  FIXED_SEED,
  REVIEW_FIXED_LEV,
  SESS_MAX,
  TFM,
  TIMEFRAMES,
  buildArchSessions,
  calcLiqPrice,
  calcNetPct,
  chalKey,
  defBest,
  fM,
  fP,
  fPr,
  findCandleIndex,
  generateSyntheticCandles,
  gradeReview,
  isBetterChallengeRecord,
  normalizeGameLev,
  pMs,
  parseCandlesCSV,
  tradeKey,
} from "./engine/pure";
import {
  ARCH_KEY,
  DK,
  SK,
  exportBackupJSON,
  loadArchive,
  loadDrawings,
  loadPersistedState,
  newArchSessId,
  parseBackupJSON,
  saveJSON,
} from "./engine/storage";
import {
  fetchBackwardCandles,
  fetchFutureCandles,
  fetchLatestCandles,
  fetchOlderCandles,
  getEarliestListingTime,
} from "./engine/market";
import {
  type ChartDrawContextState,
  type ChartMetrics,
  type RpButtonRects,
  computeMetrics,
  emptyRpRects,
  hitDrawingDetail,
  hitRpControl,
  renderChartCanvas,
} from "./engine/canvasRenderer";
import { TitleBanner } from "./components/TitleBanner";
import { TradeSidebar } from "./components/TradeSidebar";
import { RightPanel } from "./components/RightPanel";
import { AnalyticsSection } from "./components/AnalyticsSection";
import { ReportTabs } from "./components/ReportTabs";
import {
  AddTradeModal,
  BackupModal,
  MatrixModal,
  ModalShell,
  PasteTradesModal,
  ShortcutsModal,
} from "./components/Modals";

interface ContextMenuState {
  x: number;
  y: number;
  price: number;
  barIdx: number;
}

interface ToastItem {
  id: number;
  msg: string;
  tone: "info" | "ok" | "warn" | "err";
}

interface DragState {
  mode: "pan" | "rp" | "draw";
  startX: number;
  startY: number;
  startVS: number;
  rpKey?: string;
  drawIdx?: number;
  drawPart?: "body" | "p1" | "p2" | "dp" | "c12" | "c21";
  origDraw?: DrawingItem;
  startT?: number;
  startP?: number;
}

const calcLockedVC = (cutIdx: number) => Math.max(1, Math.ceil((cutIdx + 1) / 0.7));
const GAME_SET_MAX = 20;
const SETS_PER_PLATE = 5;

function resolveSlAutoTp(side: Side, curClose: number, price: number): { sl: number | null; tp: number | null } {
  const isProfitSide = side === "LONG" ? price > curClose : price < curClose;
  return isProfitSide ? { sl: null, tp: price } : { sl: price, tp: null };
}

const DEFAULT_OVERLAYS: ChartOverlayPrefs = {
  showEma20: false,
  showEma50: false,
  showEma200: false,
  showVolume: true,
  showAllRealTrades: false,
};

function periodRangeMs(period: GamePeriod, earliestMs: number): [number, number] {
  const now = Date.now() - 2 * 86400000;
  const yr = (y: number) => Date.UTC(y, 0, 1);
  if (period === "ALL") return [earliestMs, now];
  if (period === "PRE2020") return [earliestMs, Math.min(now, yr(2020) - 1)];
  const y = Number(period);
  if (!isFinite(y)) return [earliestMs, now];
  return [Math.max(earliestMs, yr(y)), Math.min(now, yr(y + 1) - 1)];
}

export default function App() {
  // Persisted domain state
  const [appState, setAppState] = useState<AppPersistedState>(() => loadPersistedState());
  const [archive, setArchive] = useState<PracticeArchive>(() => loadArchive(loadPersistedState()));
  const [drawings, setDrawings] = useState<DrawingItem[]>(() => loadDrawings());
  const [drawUndoStack, setDrawUndoStack] = useState<DrawingItem[][]>([]);

  // Chart & UI state
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [symbolInput, setSymbolInput] = useState("BTCUSDT");
  const [tf, setTf] = useState<Timeframe>("15m");
  const [tz, setTz] = useState<TimezoneMode>("LOCAL");
  const [isFs, setIsFs] = useState(false);

  const [leftOpen, setLeftOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true,
  );
  const [rightOpen, setRightOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true,
  );

  useEffect(() => {
    let wasDesktop = window.innerWidth >= 1024;
    const onResize = () => {
      const isDesktop = window.innerWidth >= 1024;
      if (wasDesktop && !isDesktop) {
        setLeftOpen(false);
        setRightOpen(false);
      }
      wasDesktop = isDesktop;
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const [listMode, setListMode] = useState<ListMode>("real");
  const [tpFilter, setTpFilter] = useState<TpFilter>("all");
  const [selTradeIdx, setSelTradeIdx] = useState<number | null>(null);
  const [openSessionId, setOpenSessionId] = useState<string | null>(null);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [selArchIdx, setSelArchIdx] = useState<number | null>(null);

  const [tool, setTool] = useState<DrawTool>("cursor");
  const [drawColor, setDrawColor] = useState("#f5b82e");
  const [overlays, setOverlays] = useState<ChartOverlayPrefs>(DEFAULT_OVERLAYS);

  const [gamePeriod, setGamePeriod] = useState<GamePeriod>("ALL");
  const [dataSource, setDataSource] = useState<DataSourceKind>("none");
  const [apiUrl, setApiUrl] = useState("");
  const [hasMorePast, setHasMorePast] = useState(false);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Practice / Replay state
  const [gameMode, setGameMode] = useState(false);
  const [reviewPracticing, setReviewPracticing] = useState(false);
  const [rpTarget, setRpTarget] = useState<TargetTradeInfo | null>(null);
  const [rpPos, setRpPos] = useState<ActivePosition | null>(null);
  const [rpOrds, setRpOrds] = useState<PendingOrder[]>([]);
  const [rpTr, setRpTr] = useState<
    Array<{
      openIdx: number;
      closeIdx: number;
      openTime: number;
      closeTime: number;
      side: Side;
      usedLev: number;
      entry: number;
      exit: number;
      pct: number;
      reason?: string;
    }>
  >([]);
  const [rpBal, setRpBal] = useState(FIXED_SEED);
  const [rvSess, setRvSess] = useState({ trades: 0, wins: 0 });
  const [busted, setBusted] = useState(false);
  const [sltpSel, setSltpSel] = useState<"sl" | "tp" | "ord">("tp");

  // Cursor / banner / modal / context menu / toast
  const [cursor, setCursor] = useState<CursorSnapshot>({ ms: null, price: null, inCandles: false });
  const [bannerFlash, setBannerFlash] = useState(false);
  const [modal, setModal] = useState<
    null | "paste" | "add" | "backup" | "shortcuts" | "matrix" | "analytics" | "report"
  >(null);
  const [ctxMenu, setCtxMenu] = useState<ContextMenuState | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [selectedDrawingIdx, setSelectedDrawingIdx] = useState<number>(-1);
  const [candleCount, setCandleCount] = useState(0);
  const [cutIRender, setCutIRender] = useState(0);

  // High-frequency refs for smooth 60fps canvas rendering & keyboard handling
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const candlesRef = useRef<ReturnType<typeof generateSyntheticCandles>>([]);
  const cutIRef = useRef(0);
  const vSRef = useRef(0);
  const vCRef = useRef(110);
  const hxRef = useRef<number | null>(null);
  const hyRef = useRef<number | null>(null);
  const draftRef = useRef<DraftDrawing | null>(null);
  const hovDRef = useRef(-1);
  const selDRef = useRef(-1);
  const hovRpRef = useRef<string | null>(null);
  const dragRpRef = useRef<string | null>(null);
  const dragStateRef = useRef<DragState | null>(null);
  const rpRectsRef = useRef<RpButtonRects>(emptyRpRects());
  const metricsRef = useRef<ChartMetrics | null>(null);
  const loadSeqRef = useRef(0);
  const lastCursorEmitRef = useRef(0);

  // Mirror React state in refs for zero-stale event callbacks
  const stateRef = useRef(appState);
  stateRef.current = appState;
  const archiveRef = useRef(archive);
  archiveRef.current = archive;
  const drawingsRef = useRef(drawings);
  drawingsRef.current = drawings;
  const symRef = useRef(symbol);
  symRef.current = symbol;
  const tfRef = useRef(tf);
  tfRef.current = tf;
  const tzRef = useRef(tz);
  tzRef.current = tz;
  const toolRef = useRef(tool);
  toolRef.current = tool;
  const colorRef = useRef(drawColor);
  colorRef.current = drawColor;
  const overlaysRef = useRef(overlays);
  overlaysRef.current = overlays;
  const gameModeRef = useRef(gameMode);
  gameModeRef.current = gameMode;
  const reviewPracRef = useRef(reviewPracticing);
  reviewPracRef.current = reviewPracticing;
  const rpTargetRef = useRef(rpTarget);
  rpTargetRef.current = rpTarget;
  const rpPosRef = useRef(rpPos);
  rpPosRef.current = rpPos;
  const rpOrdsRef = useRef(rpOrds);
  rpOrdsRef.current = rpOrds;
  const rpTrRef = useRef(rpTr);
  rpTrRef.current = rpTr;
  const rpBalRef = useRef(rpBal);
  rpBalRef.current = rpBal;
  const bustedRef = useRef(busted);
  bustedRef.current = busted;
  const sltpSelRef = useRef(sltpSel);
  sltpSelRef.current = sltpSel;
  const selTradeIdxRef = useRef(selTradeIdx);
  selTradeIdxRef.current = selTradeIdx;
  const apiUrlRef = useRef(apiUrl);
  apiUrlRef.current = apiUrl;
  const dataSourceRef = useRef(dataSource);
  dataSourceRef.current = dataSource;
  const listModeRef = useRef(listMode);
  listModeRef.current = listMode;
  const modalRef = useRef(modal);
  modalRef.current = modal;
  const isFsRef = useRef(isFs);
  isFsRef.current = isFs;

  const toast = useCallback((msg: string, tone: ToastItem["tone"] = "info") => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-3), { id, msg, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3000);
  }, []);

  const persistAppState = useCallback((updater: (prev: AppPersistedState) => AppPersistedState) => {
    const next = updater(stateRef.current);
    stateRef.current = next;
    saveJSON(SK, next);
    setAppState(next);
  }, []);

  const persistArchive = useCallback((updater: (prev: PracticeArchive) => PracticeArchive) => {
    const next = updater(archiveRef.current);
    archiveRef.current = next;
    saveJSON(ARCH_KEY, next);
    setArchive(next);
  }, []);

  const persistDrawings = useCallback(
    (next: DrawingItem[], pushUndo = false) => {
      if (pushUndo) {
        setDrawUndoStack((prev) => [...prev.slice(-24), drawingsRef.current]);
      }
      setDrawings(next);
      drawingsRef.current = next;
      saveJSON(DK, next);
    },
    [],
  );

  const buildDrawCtx = useCallback((): ChartDrawContextState => {
    const st = stateRef.current;
    const gm = gameModeRef.current;
    const liqFloor = gm ? FIXED_SEED * (1 - st.liqPct / 100) : 0;
    return {
      candles: candlesRef.current,
      tf: tfRef.current,
      tz: tzRef.current,
      symbol: symRef.current,
      cutI: cutIRef.current,
      vS: vSRef.current,
      vC: vCRef.current,
      hx: hxRef.current,
      hy: hyRef.current,
      gameMode: gm,
      reviewPracticing: reviewPracRef.current,
      rpTarget: rpTargetRef.current,
      rpPos: rpPosRef.current,
      rpTr: rpTrRef.current,
      rpOrds: rpOrdsRef.current,
      rpBal: gm ? st.gameBal : rpBalRef.current,
      liqFloor,
      liqPct: st.liqPct,
      feeRate: st.feeRate,
      busted: bustedRef.current,
      trades: st.trades,
      selTradeIdx: selTradeIdxRef.current,
      drawings: drawingsRef.current,
      draft: draftRef.current,
      hovD: hovDRef.current,
      selD: selDRef.current,
      hovRp: hovRpRef.current,
      dragRp: dragRpRef.current,
      sltpSel: sltpSelRef.current,
      overlays: overlaysRef.current,
    };
  }, []);

  const renderNow = useCallback(() => {
    const canvas = canvasRef.current;
    const wrap = canvasWrapRef.current;
    if (!canvas || !wrap) return;
    const rect = wrap.getBoundingClientRect();
    const w = Math.max(300, Math.floor(rect.width));
    const h = Math.max(320, Math.floor(rect.height));
    const res = renderChartCanvas(canvas, w, h, buildDrawCtx());
    rpRectsRef.current = res.rects;
    metricsRef.current = res.metrics;

    const now = performance.now();
    if (now - lastCursorEmitRef.current > 45 || hxRef.current === null) {
      lastCursorEmitRef.current = now;
      setCursor(res.cursor);
    }
  }, [buildDrawCtx]);

  const scheduleDraw = useCallback(() => {
    if (rafRef.current != null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      renderNow();
    });
  }, [renderNow]);

  // Trigger redraw whenever React-managed chart state changes
  useEffect(() => {
    scheduleDraw();
  }, [
    appState,
    drawings,
    symbol,
    tf,
    tz,
    overlays,
    gameMode,
    reviewPracticing,
    rpTarget,
    rpPos,
    rpOrds,
    rpTr,
    rpBal,
    busted,
    sltpSel,
    selTradeIdx,
    isFs,
    leftOpen,
    rightOpen,
    scheduleDraw,
  ]);

  // ResizeObserver for crisp DPR rendering across splits, drawers, fullscreen, and mobile rotation
  useEffect(() => {
    const wrap = canvasWrapRef.current;
    if (!wrap) return;
    const ro = new ResizeObserver(() => scheduleDraw());
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [scheduleDraw]);

  const setViewport = useCallback(
    (_nextVS: number, _nextVC: number) => {
      vSRef.current = 0;
      vCRef.current = calcLockedVC(cutIRef.current);
      scheduleDraw();
    },
    [scheduleDraw],
  );

  const fitTail = useCallback(
    (endIdx: number, _count = 110) => {
      const len = candlesRef.current.length;
      const ci = len ? Math.max(0, Math.min(len - 1, endIdx)) : 0;
      cutIRef.current = ci;
      setCutIRender(ci);
      vSRef.current = 0;
      vCRef.current = calcLockedVC(ci);
      scheduleDraw();
    },
    [scheduleDraw],
  );

  const loadMarketData = useCallback(
    async (
      sym: string,
      interval: Timeframe,
      endTimeMs = Date.now(),
      opts?: { centerMs?: number; focusTradeIdx?: number | null; preserveMode?: boolean },
    ) => {
      const cleanSym = sym.trim().toUpperCase() || "BTCUSDT";
      const seq = ++loadSeqRef.current;
      setLoading(true);
      setNotice(null);
      setSymbol(cleanSym);
      setSymbolInput(cleanSym);
      setTf(interval);
      symRef.current = cleanSym;
      tfRef.current = interval;

      const res = await fetchBackwardCandles(cleanSym, interval, endTimeMs, 3);
      if (seq !== loadSeqRef.current) return;

      candlesRef.current = res.candles;
      setCandleCount(res.candles.length);
      setApiUrl(res.apiUrl);
      apiUrlRef.current = res.apiUrl;
      setDataSource(res.source);
      dataSourceRef.current = res.source;
      setHasMorePast(res.hasMorePast);
      setNotice(res.notice || null);
      setLoading(false);

      if (!opts?.preserveMode) {
        setRpPos(null);
        rpPosRef.current = null;
        setRpOrds([]);
        rpOrdsRef.current = [];
        setRpTr([]);
        rpTrRef.current = [];
      }

      if (res.candles.length) {
        if (opts?.centerMs) {
          const idx = findCandleIndex(res.candles, opts.centerMs);
          fitTail(Math.min(res.candles.length - 1, idx + 25), 115);
        } else {
          fitTail(res.candles.length - 1, 110);
        }
      }
      if (opts?.focusTradeIdx !== undefined) {
        setSelTradeIdx(opts.focusTradeIdx);
        selTradeIdxRef.current = opts.focusTradeIdx;
      }
      scheduleDraw();
    },
    [fitTail, scheduleDraw],
  );

  // Initial load on mount
  useEffect(() => {
    void loadMarketData("BTCUSDT", "15m", Date.now());
  }, [loadMarketData]);

  // Live 12s polling when viewing latest live candle
  useEffect(() => {
    const id = window.setInterval(async () => {
      if (gameModeRef.current || reviewPracRef.current) return;
      if (dataSourceRef.current !== "fapi" && dataSourceRef.current !== "spot") return;
      if (!apiUrlRef.current || !candlesRef.current.length) return;
      const lastIdx = candlesRef.current.length - 1;
      if (cutIRef.current < lastIdx - 1) return;

      const latest = await fetchLatestCandles(apiUrlRef.current, symRef.current, tfRef.current);
      if (!latest.length) return;
      const arr = [...candlesRef.current];
      let added = false;
      for (const bar of latest) {
        const last = arr[arr.length - 1];
        if (!last) {
          arr.push(bar);
          added = true;
        } else if (bar.time === last.time) {
          arr[arr.length - 1] = bar;
        } else if (bar.time > last.time) {
          arr.push(bar);
          added = true;
        }
      }
      candlesRef.current = arr;
      if (added) {
        cutIRef.current = arr.length - 1;
        setCutIRender(cutIRef.current);
        vSRef.current = 0;
        vCRef.current = calcLockedVC(cutIRef.current);
        setCandleCount(arr.length);
      }
      scheduleDraw();
    }, 12000);
    return () => clearInterval(id);
  }, [scheduleDraw]);

  const handleLoadOlder = useCallback(async () => {
    if (!candlesRef.current.length || !apiUrlRef.current) return;
    setLoading(true);
    const firstT = candlesRef.current[0].time;
    const { older, hitEnd } = await fetchOlderCandles(apiUrlRef.current, symRef.current, tfRef.current, firstT, 2);
    setLoading(false);
    setHasMorePast(!hitEnd);
    if (older.length) {
      candlesRef.current = [...older, ...candlesRef.current];
      cutIRef.current += older.length;
      vSRef.current = 0;
      vCRef.current = calcLockedVC(cutIRef.current);
      setCutIRender(cutIRef.current);
      setCandleCount(candlesRef.current.length);
      scheduleDraw();
      toast(`과거 캔들 ${older.length}개를 추가로 불러왔습니다.`, "ok");
    } else {
      toast("더 이상 불러올 과거 데이터가 없습니다.", "info");
    }
  }, [scheduleDraw, toast]);

  // Close current active position & record result + challenge record update
  const closePosition = useCallback(
    (exitPrice: number, reason: string) => {
      const pos = rpPosRef.current;
      const candles = candlesRef.current;
      if (!pos || !candles.length) return;
      const ci = Math.min(candles.length - 1, Math.max(0, cutIRef.current));
      const bar = candles[ci];
      const st = stateRef.current;
      const isGame = gameModeRef.current;
      const feeRate = st.feeRate;
      const pct = calcNetPct(pos.side, pos.entry, exitPrice, pos.lev, feeRate);
      const maePrice = pos.side === "LONG" ? pos.maeLow : pos.maeHigh;
      const bars = Math.max(1, ci - pos.openIdx + 1);
      const durMs = Math.max(TFM[tfRef.current] || 900000, bar.time - pos.openTime);

      const prevBal = isGame ? st.gameBal : rpBalRef.current;
      const floorBal = isGame ? FIXED_SEED * (1 - st.liqPct / 100) : 0;
      let nextBal = Math.round(Math.max(0, prevBal * (1 + pct / 100)));
      let isLiq = reason === "강제청산" || pct <= -99.9;
      if (isGame && nextBal <= floorBal) {
        nextBal = Math.round(floorBal);
        isLiq = true;
      }

      const finalReason = isLiq ? "강제청산" : reason;
      const curSessId = isGame ? archiveRef.current.curGmSessId : archiveRef.current.curRvSessId;

      let rec: PracticeRecord;
      if (isGame) {
        rec = {
          id: `gm_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
          createdAt: Date.now(),
          sessionId: curSessId,
          symbol: symRef.current,
          tf: tfRef.current,
          openTime: pos.openTime,
          closeTime: bar.time,
          side: pos.side,
          usedLev: pos.lev,
          entry: pos.entry,
          exit: exitPrice,
          pct,
          durMs,
          bars,
          maePrice,
          reason: finalReason,
          isGame: true,
          endBal: nextBal,
        };
      } else {
        const tgt = rpTargetRef.current;
        const origTrade = tgt && st.trades[tgt.idx] ? st.trades[tgt.idx] : null;
        const grade = gradeReview(pos.side, pct, origTrade?.side, origTrade?.pct);
        rec = {
          id: `rv_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
          createdAt: Date.now(),
          sessionId: curSessId,
          symbol: symRef.current,
          tf: tfRef.current,
          openTime: pos.openTime,
          closeTime: bar.time,
          side: pos.side,
          usedLev: pos.lev,
          entry: pos.entry,
          exit: exitPrice,
          pct,
          durMs,
          bars,
          maePrice,
          reason: finalReason,
          targetIdx: tgt ? tgt.idx : null,
          targetKey: origTrade ? tradeKey(origTrade) : null,
          origSide: origTrade ? origTrade.side : null,
          origLev: origTrade ? origTrade.usedLev : null,
          origPct: origTrade ? origTrade.pct : null,
          dirMatch: origTrade ? pos.side === origTrade.side : null,
          verdict: grade.label,
          verdictCode: grade.code,
          onEntryBar: tgt ? pos.openIdx === tgt.openIdx : false,
        };
      }

      // Game mode liquidation before completing 20-trade set: discard record & auto-reset cleanly
      if (isGame && isLiq) {
        persistArchive((prev) => {
          const nextMeta = { ...prev.sessMeta };
          delete nextMeta[curSessId];
          return {
            ...prev,
            games: prev.games.filter((r) => r.sessionId !== curSessId),
            sessMeta: nextMeta,
            curGmSessId: newArchSessId("game"),
          };
        });
        persistAppState((prev) => ({
          ...prev,
          games: prev.games.filter((r) => r.sessionId !== curSessId),
          gameBal: FIXED_SEED,
          gameBest: {
            ...defBest(FIXED_SEED),
            bestSeed: prev.gameBest.bestSeed,
            bestWinRate: prev.gameBest.bestWinRate,
            bestWinRateGames: prev.gameBest.bestWinRateGames,
            bestStreak: prev.gameBest.bestStreak,
            bestSurvival: prev.gameBest.bestSurvival,
            bestRunPct: prev.gameBest.bestRunPct,
            bestStreakPct: prev.gameBest.bestStreakPct,
            totalRuns: (prev.gameBest.totalRuns || 0) + 1,
            runId: (prev.gameBest.runId || 1) + 1,
            runLev: 30,
            runLiq: 30,
            runPure: true,
          },
        }));
        setRpPos(null);
        rpPosRef.current = null;
        setRpOrds([]);
        rpOrdsRef.current = [];
        setRpTr([]);
        rpTrRef.current = [];
        setBusted(false);
        bustedRef.current = false;
        toast("청산됨 (-30%) · 미완주 기록은 삭제하고 새 20매매 세트로 자동 리셋했습니다.", "err");
        scheduleDraw();
        return;
      }

      // Append marker onto chart
      const marker = {
        openIdx: pos.openIdx,
        closeIdx: ci,
        openTime: pos.openTime,
        closeTime: bar.time,
        side: pos.side,
        usedLev: pos.lev,
        entry: pos.entry,
        exit: exitPrice,
        pct,
        reason: finalReason,
      };
      setRpTr((prev) => [...prev, marker]);
      rpTrRef.current = [...rpTrRef.current, marker];

      setRpPos(null);
      rpPosRef.current = null;

      // Update archive (20 trades per game set, 100 trades per review session)
      const targetMax = isGame ? GAME_SET_MAX : SESS_MAX;
      let gameSetCompleted = false;
      let completedSetsCount = 0;
      let plateItems: PracticeRecord[] = [];
      let setFinalRoi = 0;

      persistArchive((prev) => {
        const listKey = isGame ? "games" : "reviews";
        const curList = [...prev[listKey], rec];
        const sessItems = curList.filter((x) => x.sessionId === curSessId);
        const sessItemsCount = sessItems.length;
        const meta = {
          ...(prev.sessMeta[curSessId] || { status: "active" as const, createdAt: Date.now() }),
          lev: pos.lev,
          liq: isGame ? st.liqPct : 100,
        };
        let nextRvSessId = prev.curRvSessId;
        let nextGmSessId = prev.curGmSessId;
        const nextSessMeta = { ...prev.sessMeta, [curSessId]: meta };

        if (isLiq) {
          meta.status = "bust";
          meta.endedAt = Date.now();
          if (isGame) nextGmSessId = newArchSessId("game");
          else nextRvSessId = newArchSessId("review");
        } else if (sessItemsCount >= targetMax) {
          meta.status = "done";
          meta.endedAt = Date.now();
          if (isGame) {
            nextGmSessId = newArchSessId("game");
            gameSetCompleted = true;
            setFinalRoi = (nextBal / FIXED_SEED - 1) * 100;
            const doneIds: string[] = [];
            for (const item of curList) {
              if (item.sessionId && nextSessMeta[item.sessionId]?.status === "done" && !doneIds.includes(item.sessionId)) {
                doneIds.push(item.sessionId);
              }
            }
            completedSetsCount = doneIds.length;
            if (completedSetsCount > 0 && completedSetsCount % SETS_PER_PLATE === 0) {
              const plateIds = new Set(doneIds.slice(-SETS_PER_PLATE));
              plateItems = curList.filter((x) => x.sessionId && plateIds.has(x.sessionId));
            }
          } else {
            nextRvSessId = newArchSessId("review");
          }
        }
        return {
          ...prev,
          [listKey]: curList,
          sessMeta: nextSessMeta,
          curRvSessId: nextRvSessId,
          curGmSessId: nextGmSessId,
        };
      });

      if (isGame) {
        let newRecordBanner = false;
        let plateRoi = 0;
        let plateWins = 0;
        persistAppState((prev) => {
          const games = [...prev.games, rec];
          const b = { ...prev.gameBest };
          const curTrades = (b.curRunTrades || 0) + 1;
          const curWins = (b.curRunWins || 0) + (pct >= 0 ? 1 : 0);
          b.curRunTrades = curTrades;
          b.curRunWins = curWins;
          b.runElapsedMs = (b.runElapsedMs || 0) + durMs;
          b.runBars = (b.runBars || 0) + bars;
          if (b.runLev == null) b.runLev = pos.lev;
          if (b.runLiq == null) b.runLiq = prev.liqPct;
          if (b.runLev !== pos.lev || b.runLiq !== prev.liqPct) b.runPure = false;

          if (pct >= 0) {
            b.curStreak = (b.curStreak || 0) + 1;
            b.curStreakPctEq = (b.curStreakPctEq || 1) * (1 + pct / 100);
            const stPct = (b.curStreakPctEq - 1) * 100;
            if (b.curStreak > (b.bestStreak || 0)) b.bestStreak = b.curStreak;
            if (b.curStreak > (b.runMaxStreak || 0)) b.runMaxStreak = b.curStreak;
            if (stPct > (b.bestStreakPct || 0)) b.bestStreakPct = stPct;
          } else {
            b.curStreak = 0;
            b.curStreakPctEq = 1;
          }

          b.curSurvival = (b.curSurvival || 0) + 1;
          if (b.curSurvival > (b.bestSurvival || 0)) b.bestSurvival = b.curSurvival;

          if (nextBal > (b.bestSeed || FIXED_SEED)) b.bestSeed = nextBal;
          const curWr = (curWins / curTrades) * 100;
          if (curTrades >= 5 && curWr > (b.bestWinRate || 0)) {
            b.bestWinRate = curWr;
            b.bestWinRateGames = curTrades;
          }
          const roi = (nextBal / FIXED_SEED - 1) * 100;
          if (roi > (b.bestRunPct || 0)) b.bestRunPct = roi;

          const chalRecords = { ...prev.chalRecords };
          // Combine 5 completed 20-trade sets into 100-trade 1판 official record
          if (plateItems.length >= GAME_SET_MAX * SETS_PER_PLATE) {
            let eq = 1;
            let wins = 0;
            let totalMs = 0;
            let totalBars = 0;
            let curSt = 0;
            let maxSt = 0;
            for (const item of plateItems) {
              const p = Number(item.pct) || 0;
              eq *= 1 + p / 100;
              if (p >= 0) {
                wins++;
                curSt++;
                if (curSt > maxSt) maxSt = curSt;
              } else {
                curSt = 0;
              }
              totalMs += item.durMs || 0;
              totalBars += item.bars || 0;
            }
            plateRoi = (eq - 1) * 100;
            plateWins = wins;
            const plateSeed = Math.round(FIXED_SEED * eq);
            const plateWr = (wins / plateItems.length) * 100;
            const key = chalKey(30, 30);
            const old = chalRecords[key] || null;
            const candidate = {
              lev: 30,
              liq: 30,
              bestRoi: plateRoi,
              bestRoiWr: plateWr,
              bestRoiTrades: plateItems.length,
              bestRoiSeed: plateSeed,
              runStartSeed: FIXED_SEED,
              bestRoiMs: totalMs,
              bestRoiBars: totalBars,
              bestWr: Math.max(old?.bestWr || 0, plateWr),
              bestWrTrades: plateItems.length,
              bestTrades: Math.max(old?.bestTrades || 0, plateItems.length),
              bestStreak: Math.max(old?.bestStreak || 0, maxSt),
              runsCleared: (old?.runsCleared || 0) + 1,
              updatedAt: Date.now(),
            };
            if (!old || isBetterChallengeRecord(candidate, old)) {
              chalRecords[key] = candidate;
              newRecordBanner = true;
            }
          }

          if (gameSetCompleted) {
            return {
              ...prev,
              games,
              gameBal: FIXED_SEED,
              gameBest: {
                ...defBest(FIXED_SEED),
                bestSeed: b.bestSeed,
                bestWinRate: b.bestWinRate,
                bestWinRateGames: b.bestWinRateGames,
                bestStreak: b.bestStreak,
                bestSurvival: b.bestSurvival,
                bestRunPct: b.bestRunPct,
                bestStreakPct: b.bestStreakPct,
                totalRuns: (b.totalRuns || 0) + 1,
                runId: (b.runId || 1) + 1,
                runLev: 30,
                runLiq: 30,
                runPure: true,
              },
              chalRecords,
            };
          }

          return {
            ...prev,
            games,
            gameBal: nextBal,
            gameBest: b,
            chalRecords,
          };
        });

        if (gameSetCompleted) {
          setRpOrds([]);
          rpOrdsRef.current = [];
          setRpTr([]);
          rpTrRef.current = [];
          setBusted(false);
          bustedRef.current = false;
          if (plateItems.length >= GAME_SET_MAX * SETS_PER_PLATE) {
            toast(
              `100매매 1판(20매매×5세트) 완주! 합산 ${fP(plateRoi)} (${plateWins}승 ${plateItems.length - plateWins}패)`,
              "ok",
            );
          } else {
            toast(
              `20매매 세트 완주! (${fP(setFinalRoi)} · ${completedSetsCount % SETS_PER_PLATE}/5세트) · 다음 세트로 시작합니다.`,
              "ok",
            );
          }
        } else {
          toast(`${finalReason}: ${fP(pct)} (잔고 ${fM(nextBal)})`, pct >= 0 ? "ok" : "warn");
        }
        if (newRecordBanner) {
          setBannerFlash(true);
          setTimeout(() => setBannerFlash(false), 1800);
        }
      } else {
        setRpBal(nextBal);
        rpBalRef.current = nextBal;
        setRvSess((prev) => ({ trades: prev.trades + 1, wins: prev.wins + (pct >= 0 ? 1 : 0) }));
        persistAppState((prev) => ({ ...prev, reviews: [...prev.reviews, rec] }));
        if (isLiq) {
          setBusted(true);
          bustedRef.current = true;
          toast("복기 계좌 청산! W키 또는 R키로 초기화하세요.", "err");
        } else {
          toast(`${rec.verdict || finalReason}: ${fP(pct)}`, pct >= 0 ? "ok" : "warn");
        }
      }
      scheduleDraw();
    },
    [persistAppState, persistArchive, scheduleDraw, toast],
  );

  const openMarketPos = useCallback(
    (side: Side) => {
      const candles = candlesRef.current;
      if (!candles.length || bustedRef.current) return;
      if (!gameModeRef.current && !reviewPracRef.current) {
        // Enter free review practice cleanly if user clicks Long/Short right away
        setReviewPracticing(true);
        reviewPracRef.current = true;
      }
      const existing = rpPosRef.current;
      const bar = candles[Math.min(candles.length - 1, Math.max(0, cutIRef.current))];
      if (existing) {
        if (existing.side === side) {
          toast(`이미 ${side} 포지션이 열려 있습니다.`, "info");
          return;
        }
        closePosition(bar.close, "스위칭 청산");
      }
      const lev = gameModeRef.current ? stateRef.current.gameLev : REVIEW_FIXED_LEV;
      const pos: ActivePosition = {
        openIdx: cutIRef.current,
        openTime: bar.time,
        side,
        lev,
        entry: bar.close,
        sl: null,
        tp: null,
        maeLow: bar.low,
        maeHigh: bar.high,
      };
      setRpOrds([]);
      rpOrdsRef.current = [];
      setRpPos(pos);
      rpPosRef.current = pos;
      setSltpSel("tp");
      sltpSelRef.current = "tp";
      toast(`${side === "LONG" ? "시장가 롱" : "시장가 숏"} ${lev}x 진입 @ ${fPr(bar.close)}`, "ok");
      scheduleDraw();
    },
    [closePosition, scheduleDraw, toast],
  );

  const placeLimitOrder = useCallback(
    (side: Side, customPrice?: number) => {
      const candles = candlesRef.current;
      if (!candles.length || bustedRef.current || rpPosRef.current) return;
      if (!gameModeRef.current && !reviewPracRef.current) {
        setReviewPracticing(true);
        reviewPracRef.current = true;
      }
      const bar = candles[Math.min(candles.length - 1, Math.max(0, cutIRef.current))];
      const price =
        customPrice != null && customPrice > 0
          ? customPrice
          : side === "LONG"
            ? bar.close * 0.994
            : bar.close * 1.006;
      const lev = gameModeRef.current ? stateRef.current.gameLev : REVIEW_FIXED_LEV;
      const ord: PendingOrder = {
        id: Date.now() + Math.floor(Math.random() * 1000),
        side,
        price,
        lev,
        sl: null,
        tp: null,
      };
      const next = [ord];
      setRpOrds(next);
      rpOrdsRef.current = next;
      setSltpSel("ord");
      sltpSelRef.current = "ord";
      toast(`지정가 ${side === "LONG" ? "롱" : "숏"} 배치 @ ${fPr(price)}`, "info");
      scheduleDraw();
    },
    [scheduleDraw, toast],
  );

  const stepBar = useCallback(
    async (dir: 1 | -1) => {
      const candles = candlesRef.current;
      if (!candles.length) return;
      if (dir === -1) {
        const nextCut = Math.max(10, cutIRef.current - 1);
        cutIRef.current = nextCut;
        setCutIRender(nextCut);
        vSRef.current = 0;
        vCRef.current = calcLockedVC(nextCut);
        scheduleDraw();
        return;
      }

      if (bustedRef.current) return;
      let nextCut = cutIRef.current + 1;
      if (nextCut >= candles.length) {
        if (apiUrlRef.current && dataSourceRef.current !== "sim" && dataSourceRef.current !== "csv") {
          const more = await fetchFutureCandles(
            apiUrlRef.current,
            symRef.current,
            tfRef.current,
            candles[candles.length - 1].time,
            1,
          );
          if (more.length) {
            candlesRef.current = [...candles, ...more];
            setCandleCount(candlesRef.current.length);
          }
        }
        if (nextCut >= candlesRef.current.length) {
          toast("마지막 봉에 도달했습니다.", "info");
          return;
        }
      }

      cutIRef.current = nextCut;
      setCutIRender(nextCut);
      const bar = candlesRef.current[nextCut];
      vSRef.current = 0;
      vCRef.current = calcLockedVC(nextCut);

      // 1) Check pending limit order fills
      if (!rpPosRef.current && rpOrdsRef.current.length) {
        const ord = rpOrdsRef.current[0];
        if (bar.low <= ord.price && ord.price <= bar.high) {
          const filled: ActivePosition = {
            openIdx: nextCut,
            openTime: bar.time,
            side: ord.side,
            lev: ord.lev,
            entry: ord.price,
            sl: ord.sl,
            tp: ord.tp,
            maeLow: bar.low,
            maeHigh: bar.high,
          };
          setRpOrds([]);
          rpOrdsRef.current = [];
          setRpPos(filled);
          rpPosRef.current = filled;
          toast(`지정가 ${ord.side === "LONG" ? "롱" : "숏"} 체결 @ ${fPr(ord.price)}`, "ok");
        }
      }

      // 2) Check open position liquidation / SL / TP
      const pos = rpPosRef.current;
      if (pos) {
        const updatedPos = {
          ...pos,
          maeLow: Math.min(pos.maeLow, bar.low),
          maeHigh: Math.max(pos.maeHigh, bar.high),
        };
        rpPosRef.current = updatedPos;
        setRpPos(updatedPos);

        const st = stateRef.current;
        const floorBal = gameModeRef.current ? FIXED_SEED * (1 - st.liqPct / 100) : 0;
        const curBal = gameModeRef.current ? st.gameBal : rpBalRef.current;
        const lp = calcLiqPrice(pos.side, pos.entry, pos.lev, curBal, floorBal, st.feeRate);

        const hitLiq = lp > 0 && (pos.side === "LONG" ? bar.low <= lp : bar.high >= lp);
        const hitSL =
          pos.sl != null && (pos.side === "LONG" ? bar.low <= pos.sl : bar.high >= pos.sl);
        const hitTP =
          pos.tp != null && (pos.side === "LONG" ? bar.high >= pos.tp : bar.low <= pos.tp);

        if (hitLiq) {
          closePosition(lp, "강제청산");
        } else if (hitSL) {
          closePosition(pos.sl!, "손절(SL)");
        } else if (hitTP) {
          const tpPrice = pos.tp!;
          const revSide: Side = pos.side === "LONG" ? "SHORT" : "LONG";
          const revLev = pos.lev;
          const revSl = calcLiqPrice(revSide, tpPrice, revLev, 100, 80, st.feeRate);
          closePosition(tpPrice, "익절(역스위칭)");
          if (!bustedRef.current && rpTrRef.current.length > 0) {
            const revOrd: PendingOrder = {
              id: Date.now() + Math.floor(Math.random() * 1000),
              side: revSide,
              price: tpPrice,
              lev: revLev,
              sl: revSl > 0 ? revSl : null,
              tp: null,
            };
            rpOrdsRef.current = [revOrd];
            setRpOrds([revOrd]);
            toast(
              `익절 체결 → 역스위칭 지정가 ${revSide === "LONG" ? "롱" : "숏"} 예약 @ ${fPr(tpPrice)} (SL -20%: ${fPr(revSl)})`,
              "ok",
            );
          }
        }
      }

      scheduleDraw();
    },
    [closePosition, scheduleDraw, toast],
  );

  const handleCloseOrCancel = useCallback(() => {
    if (rpPosRef.current) {
      const bar = candlesRef.current[Math.min(candlesRef.current.length - 1, cutIRef.current)];
      if (bar) closePosition(bar.close, "수동 청산");
      return;
    }
    if (rpOrdsRef.current.length) {
      setRpOrds([]);
      rpOrdsRef.current = [];
      toast("지정가 주문을 취소했습니다.", "info");
      scheduleDraw();
      return;
    }
    if (selDRef.current >= 0) {
      const idx = selDRef.current;
      persistDrawings(
        drawingsRef.current.filter((_, i) => i !== idx),
        true,
      );
      selDRef.current = -1;
      setSelectedDrawingIdx(-1);
      toast("선택한 그림을 삭제했습니다.", "info");
      scheduleDraw();
    }
  }, [closePosition, persistDrawings, scheduleDraw, toast]);

  const startReviewPractice = useCallback(
    (targetIdx?: number | null) => {
      const st = stateRef.current;
      const idx = targetIdx !== undefined ? targetIdx : selTradeIdxRef.current;
      setGameMode(false);
      gameModeRef.current = false;
      setReviewPracticing(true);
      reviewPracRef.current = true;
      setBusted(false);
      bustedRef.current = false;
      setRpPos(null);
      rpPosRef.current = null;
      setRpOrds([]);
      rpOrdsRef.current = [];
      setRpTr([]);
      rpTrRef.current = [];

      if (idx != null && st.trades[idx]) {
        const t = st.trades[idx];
        const openMs = pMs(t.openTime || t.date, tzRef.current);
        const closeMs = pMs(t.closeTime || t.openTime || t.date, tzRef.current);
        const openIdx = findCandleIndex(candlesRef.current, openMs);
        const closeIdx = findCandleIndex(candlesRef.current, closeMs);
        const tgt: TargetTradeInfo = { idx, openIdx: Math.max(0, openIdx), closeIdx: Math.max(openIdx, closeIdx) };
        setRpTarget(tgt);
        rpTargetRef.current = tgt;
        fitTail(Math.max(10, tgt.openIdx), 95);
        toast(`#${idx + 1} ${t.symbol} 진입 시점 블라인드 복기 시작 (10x 고정)`, "info");
      } else {
        setRpTarget(null);
        rpTargetRef.current = null;
        const cut = Math.max(30, Math.min(candlesRef.current.length - 1, cutIRef.current));
        fitTail(cut, 95);
        toast("현재 구간 자유 복기 연습 시작 (10x 고정)", "info");
      }
      scheduleDraw();
    },
    [fitTail, scheduleDraw, toast],
  );

  const revealAnswer = useCallback(() => {
    setReviewPracticing(false);
    reviewPracRef.current = false;
    if (rpTargetRef.current) {
      fitTail(Math.min(candlesRef.current.length - 1, rpTargetRef.current.closeIdx + 20), 115);
    } else {
      fitTail(candlesRef.current.length - 1, 110);
    }
    toast("정답 및 이후 차트를 공개했습니다.", "ok");
    scheduleDraw();
  }, [fitTail, scheduleDraw, toast]);

  const startRandomGame = useCallback(async () => {
    setListMode("game");
    listModeRef.current = "game";
    setGameMode(true);
    gameModeRef.current = true;
    setReviewPracticing(false);
    reviewPracRef.current = false;
    setRpTarget(null);
    rpTargetRef.current = null;
    setRpPos(null);
    rpPosRef.current = null;
    setRpOrds([]);
    rpOrdsRef.current = [];
    setRpTr([]);
    rpTrRef.current = [];
    setBusted(false);
    bustedRef.current = false;

    const cleanSym = symRef.current || "BTCUSDT";
    const interval = tfRef.current;

    if (dataSourceRef.current === "csv" && candlesRef.current.length > 100) {
      const cut = 50 + Math.floor(Math.random() * Math.max(10, candlesRef.current.length - 100));
      fitTail(cut, 100);
      toast(`랜덤 게임 출제! (CSV 구간 · ${stateRef.current.gameLev}x / -${stateRef.current.liqPct}%)`, "ok");
      return;
    }

    setLoading(true);
    try {
      const earliest = await getEarliestListingTime(cleanSym);
      const [lo, hi] = periodRangeMs(gamePeriod, earliest);
      const randEnd = lo + Math.random() * Math.max(86400000, hi - lo);
      const res = await fetchBackwardCandles(cleanSym, interval, randEnd, 2);
      candlesRef.current = res.candles;
      setCandleCount(res.candles.length);
      setApiUrl(res.apiUrl);
      apiUrlRef.current = res.apiUrl;
      setDataSource(res.source);
      dataSourceRef.current = res.source;
      setHasMorePast(res.hasMorePast);
      setNotice(res.notice || null);
      setLoading(false);

      const maxCut = Math.max(40, res.candles.length - 60);
      const minCut = Math.min(maxCut, Math.max(30, Math.floor(res.candles.length * 0.35)));
      const cut =
        res.candles.length > 90
          ? minCut + Math.floor(Math.random() * Math.max(1, maxCut - minCut))
          : Math.max(15, res.candles.length - 1);
      fitTail(cut, 100);
      toast(
        `랜덤 게임 시작! (${cleanSym} ${interval} · ${stateRef.current.gameLev}x / 청산 -${stateRef.current.liqPct}%)`,
        "ok",
      );
    } catch {
      setLoading(false);
    }
  }, [fitTail, gamePeriod, toast]);

  const resetRun = useCallback(
    (_overrideLev?: number, _overrideLiq?: number) => {
      const targetLev = 30;
      const targetLiq = 30;

      setRpPos(null);
      rpPosRef.current = null;
      setRpOrds([]);
      rpOrdsRef.current = [];
      setRpTr([]);
      rpTrRef.current = [];
      setBusted(false);
      bustedRef.current = false;

      if (gameModeRef.current || _overrideLev != null) {
        persistArchive((prev) => {
          const curId = prev.curGmSessId;
          const prevMeta = prev.sessMeta[curId];
          const updatedMeta =
            prevMeta && prevMeta.status === "active"
              ? { ...prevMeta, status: "stopped" as const, endedAt: Date.now() }
              : prevMeta;
          return {
            ...prev,
            sessMeta: updatedMeta ? { ...prev.sessMeta, [curId]: updatedMeta } : prev.sessMeta,
            curGmSessId: newArchSessId("game"),
          };
        });
        persistAppState((prev) => ({
          ...prev,
          gameLev: targetLev,
          liqPct: targetLiq,
          gameBal: FIXED_SEED,
          gameBest: {
            ...defBest(FIXED_SEED),
            bestSeed: prev.gameBest.bestSeed,
            bestWinRate: prev.gameBest.bestWinRate,
            bestWinRateGames: prev.gameBest.bestWinRateGames,
            bestStreak: prev.gameBest.bestStreak,
            bestSurvival: prev.gameBest.bestSurvival,
            bestRunPct: prev.gameBest.bestRunPct,
            bestStreakPct: prev.gameBest.bestStreakPct,
            totalRuns: (prev.gameBest.totalRuns || 0) + 1,
            runId: (prev.gameBest.runId || 1) + 1,
            runLev: targetLev,
            runLiq: targetLiq,
            runPure: true,
          },
        }));
        toast(`새 20매매 세트 시작 (${targetLev}x · -${targetLiq}% · 100,000원 · 5세트=100매매 1판)`, "ok");
      } else {
        setRpBal(FIXED_SEED);
        rpBalRef.current = FIXED_SEED;
        setRvSess({ trades: 0, wins: 0 });
        toast("복기 연습 시드를 100,000원으로 초기화했습니다.", "info");
      }
      scheduleDraw();
    },
    [persistAppState, persistArchive, scheduleDraw, toast],
  );

  // Jump to real trade on chart
  const handleSelectRealTrade = useCallback(
    (idx: number) => {
      const t = stateRef.current.trades[idx];
      if (!t) return;
      setGameMode(false);
      gameModeRef.current = false;
      setReviewPracticing(false);
      reviewPracRef.current = false;
      setBusted(false);
      bustedRef.current = false;
      setSelTradeIdx(idx);
      selTradeIdxRef.current = idx;
      const openMs = pMs(t.openTime || t.date, tzRef.current);
      const closeMs = pMs(t.closeTime || t.openTime || t.date, tzRef.current);
      const tSym = (t.symbol || "BTCUSDT").toUpperCase();
      const targetEnd = closeMs ? closeMs + (TFM[tfRef.current] || 900000) * 60 : Date.now();
      if (tSym !== symRef.current || !candlesRef.current.length || (openMs && openMs < candlesRef.current[0].time)) {
        void loadMarketData(tSym, tfRef.current, targetEnd, { centerMs: openMs || undefined, focusTradeIdx: idx });
      } else {
        const ci = findCandleIndex(candlesRef.current, closeMs || openMs);
        fitTail(Math.min(candlesRef.current.length - 1, Math.max(20, ci + 25)), 110);
      }
      scheduleDraw();
    },
    [fitTail, loadMarketData, scheduleDraw],
  );

  const handleSelectArchiveRec = useCallback(
    (kind: "review" | "game", idx: number) => {
      const list = kind === "game" ? archiveRef.current.games : archiveRef.current.reviews;
      const rec = list[idx];
      if (!rec) return;
      setSelArchIdx(idx);
      setGameMode(false);
      gameModeRef.current = false;
      setReviewPracticing(false);
      reviewPracRef.current = false;
      const targetEnd = rec.closeTime + (TFM[rec.tf] || 900000) * 60;
      void loadMarketData(rec.symbol, rec.tf, targetEnd, { centerMs: rec.openTime });
      setRpTr([
        {
          openIdx: 0,
          closeIdx: 0,
          openTime: rec.openTime,
          closeTime: rec.closeTime,
          side: rec.side,
          usedLev: rec.usedLev,
          entry: rec.entry,
          exit: rec.exit,
          pct: rec.pct,
          reason: rec.reason,
        },
      ]);
      toast(`${rec.symbol} ${rec.tf} 기록 위치로 이동했습니다.`, "info");
    },
    [loadMarketData, toast],
  );

  // Nudge limit order or SL/TP with arrow keys
  const nudgeOrderOrSLTP = useCallback(
    (dir: 1 | -1, isShift: boolean) => {
      const candles = candlesRef.current;
      if (!candles.length) return;
      const bar = candles[Math.min(candles.length - 1, cutIRef.current)];
      const stepRatio = 0.0025;
      const delta = bar.close * stepRatio * dir;

      if (isShift) {
        const pos = rpPosRef.current;
        const target = sltpSelRef.current === "sl" ? "sl" : "tp";
        if (pos) {
          const base =
            target === "tp"
              ? pos.tp ?? (pos.side === "LONG" ? pos.entry * 1.01 : pos.entry * 0.99)
              : pos.sl ?? (pos.side === "LONG" ? pos.entry * 0.99 : pos.entry * 1.01);
          const next = { ...pos, [target]: Math.max(0.0001, base + delta) };
          rpPosRef.current = next;
          setRpPos(next);
          scheduleDraw();
          return;
        }
        if (rpOrdsRef.current.length) {
          const ord = rpOrdsRef.current[rpOrdsRef.current.length - 1];
          const base =
            ord.sl ??
            ord.tp ??
            (ord.side === "LONG" ? ord.price * 0.99 : ord.price * 1.01);
          const nextPrice = Math.max(0.0001, base + delta);
          const mapped = resolveSlAutoTp(ord.side, bar.close, nextPrice);
          const updated = { ...ord, sl: mapped.sl, tp: mapped.tp };
          const arr = [...rpOrdsRef.current.slice(0, -1), updated];
          rpOrdsRef.current = arr;
          setRpOrds(arr);
          scheduleDraw();
        }
        return;
      }

      if (rpPosRef.current) return;
      if (!rpOrdsRef.current.length) {
        placeLimitOrder(dir === 1 ? "SHORT" : "LONG");
        return;
      }
      const ord = rpOrdsRef.current[rpOrdsRef.current.length - 1];
      const nextPrice = Math.max(0.0001, ord.price + delta);
      const nextSide: Side = nextPrice >= bar.close ? "SHORT" : "LONG";
      const arr = [...rpOrdsRef.current.slice(0, -1), { ...ord, price: nextPrice, side: nextSide }];
      rpOrdsRef.current = arr;
      setRpOrds(arr);
      scheduleDraw();
    },
    [placeLimitOrder, scheduleDraw],
  );

  // Global keyboard shortcuts (preserving original HTML workflows)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable);

      if (e.key === "Escape") {
        if (ctxMenu) {
          setCtxMenu(null);
          return;
        }
        if (modalRef.current) {
          setModal(null);
          return;
        }
        if (draftRef.current) {
          draftRef.current = null;
          scheduleDraw();
          return;
        }
        if (toolRef.current !== "cursor") {
          setTool("cursor");
          toolRef.current = "cursor";
          return;
        }
        if (isFsRef.current) {
          setIsFs(false);
          return;
        }
        return;
      }

      if (typing || modalRef.current) return;

      if (e.key === "?") {
        e.preventDefault();
        setModal("shortcuts");
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        setDrawUndoStack((prev) => {
          if (!prev.length) return prev;
          const last = prev[prev.length - 1];
          setDrawings(last);
          drawingsRef.current = last;
          saveJSON(DK, last);
          toast("마지막 그리기를 실행 취소했습니다.", "info");
          scheduleDraw();
          return prev.slice(0, -1);
        });
        return;
      }

      if (e.key === "Enter") {
        e.preventDefault();
        setIsFs((v) => !v);
        return;
      }

      // Numpad 1~4 -> Timeframes (15m / 1h / 4h / 1d); all other Numpad keys disabled
      if (e.code.startsWith("Numpad")) {
        const npTfMap: Record<string, Timeframe> = {
          Numpad1: "15m",
          Numpad2: "1h",
          Numpad3: "4h",
          Numpad4: "1d",
        };
        const nextTf = npTfMap[e.code];
        if (nextTf) {
          e.preventDefault();
          void loadMarketData(symRef.current, nextTf, Date.now());
        }
        return;
      }

      // Top-row 1 / 2 / 3 -> List mode (실제 / 복기 / 랜덤)
      if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.key === "1" || e.key === "2" || e.key === "3")) {
        e.preventDefault();
        const modeMap: Record<string, ListMode> = { "1": "real", "2": "review", "3": "game" };
        setListMode(modeMap[e.key]);
        setOpenSessionId(null);
        return;
      }

      const k = e.key.toLowerCase();
      if (k === "a" || k === "s") {
        e.preventDefault();
        vSRef.current = 0;
        vCRef.current = calcLockedVC(cutIRef.current);
        scheduleDraw();
        return;
      }
      if (k === "e") {
        e.preventDefault();
        handleCloseOrCancel();
        return;
      }
      if (k === "w") {
        e.preventDefault();
        startReviewPractice();
        return;
      }
      if (k === "q") {
        e.preventDefault();
        void startRandomGame();
        return;
      }
      if (k === "r") {
        e.preventDefault();
        resetRun();
        return;
      }
      if (e.key === " " || e.key === "]" || e.key === ".") {
        e.preventDefault();
        void stepBar(1);
        return;
      }
      if (e.key === "[" || e.key === ",") {
        e.preventDefault();
        void stepBar(-1);
        return;
      }
      if (e.key === "Tab" || (e.shiftKey && (e.key === "ArrowLeft" || e.key === "ArrowRight"))) {
        if (rpPosRef.current || rpOrdsRef.current.length) {
          e.preventDefault();
          const next = sltpSelRef.current === "tp" ? "sl" : "tp";
          setSltpSel(next);
          sltpSelRef.current = next;
          scheduleDraw();
          return;
        }
      }
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        const delta = e.key === "ArrowRight" ? 1 : -1;
        const trades = stateRef.current.trades;
        if (listModeRef.current === "real" && trades.length) {
          const cur = selTradeIdxRef.current ?? -1;
          const nextIdx = Math.max(0, Math.min(trades.length - 1, cur + delta));
          handleSelectRealTrade(nextIdx);
        }
        return;
      }
      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault();
        nudgeOrderOrSLTP(e.key === "ArrowUp" ? 1 : -1, e.shiftKey);
        return;
      }
      if (e.key === "Backspace") {
        e.preventDefault();
        handleCloseOrCancel();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    ctxMenu,
    handleCloseOrCancel,
    handleSelectRealTrade,
    loadMarketData,
    nudgeOrderOrSLTP,
    resetRun,
    scheduleDraw,
    setViewport,
    startRandomGame,
    startReviewPractice,
    stepBar,
    toast,
  ]);

  // Canvas pointer handlers (with TP click bug fixed!)
  const getLocalXY = (e: React.PointerEvent<HTMLCanvasElement> | React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button === 2) return;
    setCtxMenu(null);
    const { x, y } = getLocalXY(e);
    hxRef.current = x;
    hyRef.current = y;
    const m = metricsRef.current || computeMetrics(e.currentTarget.clientWidth, e.currentTarget.clientHeight, buildDrawCtx());
    const clickP = m.y2P(y);
    const clickT = m.x2T(x);

    const curTool = toolRef.current;
    if (curTool === "hline") {
      persistDrawings([...drawingsRef.current, { id: Date.now(), symbol: symRef.current, type: "hline", color: colorRef.current, price: clickP }], true);
      scheduleDraw();
      return;
    }
    if (curTool === "line" || curTool === "rect") {
      if (!draftRef.current) {
        draftRef.current = { type: curTool, color: colorRef.current, t1: clickT, p1: clickP };
      } else {
        const d = draftRef.current;
        persistDrawings([...drawingsRef.current, { id: Date.now(), symbol: symRef.current, type: curTool, color: d.color, t1: d.t1, p1: d.p1, t2: clickT, p2: clickP }], true);
        draftRef.current = null;
      }
      scheduleDraw();
      return;
    }
    if (curTool === "channel") {
      if (!draftRef.current) {
        draftRef.current = { type: "channel", step: 1, color: colorRef.current, t1: clickT, p1: clickP };
      } else if (draftRef.current.step === 1) {
        draftRef.current = { ...draftRef.current, step: 2, t2: clickT, p2: clickP };
      } else {
        const d = draftRef.current;
        const dt = (d.t2 || 0) - d.t1;
        const bp = dt ? d.p1 + (((d.p2 || 0) - d.p1) / dt) * (clickT - d.t1) : d.p1;
        persistDrawings(
          [
            ...drawingsRef.current,
            { id: Date.now(), symbol: symRef.current, type: "channel", color: d.color, t1: d.t1, p1: d.p1, t2: d.t2, p2: d.p2, dp: clickP - bp },
          ],
          true,
        );
        draftRef.current = null;
      }
      scheduleDraw();
      return;
    }
    if (curTool === "eraser") {
      const hit = hitDrawingDetail(x, y, m, drawingsRef.current, symRef.current);
      if (hit) {
        persistDrawings(drawingsRef.current.filter((_, i) => i !== hit.idx), true);
        if (selDRef.current === hit.idx) {
          selDRef.current = -1;
          setSelectedDrawingIdx(-1);
        }
        scheduleDraw();
      }
      return;
    }

    // Shift+drag directly on chart sets/adjusts SL (auto-flips to TP past current price)
    if (e.shiftKey && !e.ctrlKey && !e.metaKey) {
      const candles = candlesRef.current;
      const bar = candles[Math.min(candles.length - 1, Math.max(0, cutIRef.current))];
      if (bar && !rpPosRef.current && rpOrdsRef.current.length) {
        const last = rpOrdsRef.current[rpOrdsRef.current.length - 1];
        const mapped = resolveSlAutoTp(last.side, bar.close, clickP);
        const arr = [...rpOrdsRef.current.slice(0, -1), { ...last, sl: mapped.sl, tp: mapped.tp }];
        rpOrdsRef.current = arr;
        setRpOrds(arr);
        setSltpSel(mapped.tp ? "tp" : "sl");
        sltpSelRef.current = mapped.tp ? "tp" : "sl";
        dragRpRef.current = "ord_sl";
        dragStateRef.current = { mode: "rp", startX: x, startY: y, startVS: vSRef.current, rpKey: "ord_sl" };
        e.currentTarget.setPointerCapture(e.pointerId);
        scheduleDraw();
        return;
      }
      if (bar && rpPosRef.current) {
        const pos = rpPosRef.current;
        const mapped = resolveSlAutoTp(pos.side, bar.close, clickP);
        const next = { ...pos, sl: mapped.sl, tp: mapped.tp };
        rpPosRef.current = next;
        setRpPos(next);
        setSltpSel(mapped.tp ? "tp" : "sl");
        sltpSelRef.current = mapped.tp ? "tp" : "sl";
        dragRpRef.current = "sl";
        dragStateRef.current = { mode: "rp", startX: x, startY: y, startVS: vSRef.current, rpKey: "sl" };
        e.currentTarget.setPointerCapture(e.pointerId);
        scheduleDraw();
        return;
      }
    }

    // Cursor mode: check interactive position/SL/TP/order pills first
    const hitRp = hitRpControl(x, y, m, rpRectsRef.current, rpPosRef.current, rpOrdsRef.current);
    if (hitRp) {
      if (hitRp === "close_pos") {
        handleCloseOrCancel();
        return;
      }
      if (hitRp === "sl_clear" && rpPosRef.current) {
        const next = { ...rpPosRef.current, sl: null };
        rpPosRef.current = next;
        setRpPos(next);
        scheduleDraw();
        return;
      }
      if (hitRp === "tp_clear" && rpPosRef.current) {
        const next = { ...rpPosRef.current, tp: null };
        rpPosRef.current = next;
        setRpPos(next);
        scheduleDraw();
        return;
      }
      if (hitRp === "ord_sl_clear" && rpOrdsRef.current.length) {
        const last = { ...rpOrdsRef.current[rpOrdsRef.current.length - 1], sl: null };
        const arr = [...rpOrdsRef.current.slice(0, -1), last];
        rpOrdsRef.current = arr;
        setRpOrds(arr);
        scheduleDraw();
        return;
      }
      if (hitRp === "ord_tp_clear" && rpOrdsRef.current.length) {
        const last = { ...rpOrdsRef.current[rpOrdsRef.current.length - 1], tp: null };
        const arr = [...rpOrdsRef.current.slice(0, -1), last];
        rpOrdsRef.current = arr;
        setRpOrds(arr);
        scheduleDraw();
        return;
      }
      if (hitRp.startsWith("ord_clear:")) {
        const oi = Number(hitRp.split(":")[1]);
        const arr = rpOrdsRef.current.filter((_, idx) => idx !== oi);
        rpOrdsRef.current = arr;
        setRpOrds(arr);
        scheduleDraw();
        return;
      }

      // FIXED BUG: accurately select "tp" when clicking tp or ord_tp (original HTML had a typo setting "sl")
      if (hitRp === "tp" || hitRp === "ord_tp") {
        setSltpSel("tp");
        sltpSelRef.current = "tp";
      } else if (hitRp === "sl" || hitRp === "ord_sl") {
        setSltpSel("sl");
        sltpSelRef.current = "sl";
      } else if (hitRp.startsWith("ord:")) {
        setSltpSel("ord");
        sltpSelRef.current = "ord";
      }

      dragRpRef.current = hitRp;
      dragStateRef.current = { mode: "rp", startX: x, startY: y, startVS: vSRef.current, rpKey: hitRp };
      e.currentTarget.setPointerCapture(e.pointerId);
      scheduleDraw();
      return;
    }

    // Check drawing hit
    const hitD = hitDrawingDetail(x, y, m, drawingsRef.current, symRef.current);
    if (hitD) {
      selDRef.current = hitD.idx;
      setSelectedDrawingIdx(hitD.idx);
      dragStateRef.current = {
        mode: "draw",
        startX: x,
        startY: y,
        startVS: vSRef.current,
        drawIdx: hitD.idx,
        drawPart: hitD.part,
        origDraw: { ...drawingsRef.current[hitD.idx] },
        startT: clickT,
        startP: clickP,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      scheduleDraw();
      return;
    }

    // Default: pan chart
    selDRef.current = -1;
    setSelectedDrawingIdx(-1);
    dragStateRef.current = { mode: "pan", startX: x, startY: y, startVS: vSRef.current };
    e.currentTarget.setPointerCapture(e.pointerId);
    scheduleDraw();
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = getLocalXY(e);
    hxRef.current = x;
    hyRef.current = y;
    const m = metricsRef.current;
    if (!m) {
      scheduleDraw();
      return;
    }

    const ds = dragStateRef.current;
    if (ds?.mode === "pan") {
      vSRef.current = 0;
      vCRef.current = calcLockedVC(cutIRef.current);
      scheduleDraw();
      return;
    }

    if (ds?.mode === "rp" && ds.rpKey) {
      const newP = Math.max(0.0001, m.y2P(y));
      if (ds.rpKey === "tp" && rpPosRef.current) {
        const next = { ...rpPosRef.current, tp: newP };
        rpPosRef.current = next;
        setRpPos(next);
      } else if (ds.rpKey === "sl" && rpPosRef.current) {
        const candles = candlesRef.current;
        const bar = candles[Math.min(candles.length - 1, Math.max(0, cutIRef.current))];
        const pos = rpPosRef.current;
        const next = bar
          ? { ...pos, ...resolveSlAutoTp(pos.side, bar.close, newP) }
          : { ...pos, sl: newP };
        rpPosRef.current = next;
        setRpPos(next);
      } else if ((ds.rpKey === "ord_sl" || ds.rpKey === "ord_tp") && rpOrdsRef.current.length) {
        const candles = candlesRef.current;
        const bar = candles[Math.min(candles.length - 1, Math.max(0, cutIRef.current))];
        const last = rpOrdsRef.current[rpOrdsRef.current.length - 1];
        const mapped = bar
          ? resolveSlAutoTp(last.side, bar.close, newP)
          : { sl: newP, tp: null };
        const arr = [...rpOrdsRef.current.slice(0, -1), { ...last, sl: mapped.sl, tp: mapped.tp }];
        rpOrdsRef.current = arr;
        setRpOrds(arr);
        setSltpSel(mapped.tp ? "tp" : "sl");
        sltpSelRef.current = mapped.tp ? "tp" : "sl";
      } else if (ds.rpKey.startsWith("ord:")) {
        const oi = Number(ds.rpKey.split(":")[1]);
        const candles = candlesRef.current;
        const bar = candles[Math.min(candles.length - 1, cutIRef.current)];
        const arr: PendingOrder[] = rpOrdsRef.current.map((ord, idx) =>
          idx === oi ? { ...ord, price: newP, side: (bar && newP >= bar.close ? "SHORT" : "LONG") as Side } : ord,
        );
        rpOrdsRef.current = arr;
        setRpOrds(arr);
      }
      scheduleDraw();
      return;
    }

    if (ds?.mode === "draw" && ds.drawIdx != null && ds.origDraw && ds.startT != null && ds.startP != null) {
      const curT = m.x2T(x);
      const curP = m.y2P(y);
      const dt = curT - ds.startT;
      const dp = curP - ds.startP;
      const orig = ds.origDraw;
      let updated: DrawingItem = { ...orig };
      if (orig.type === "hline" && orig.price != null) {
        updated.price = Math.max(0.0001, orig.price + dp);
      } else if (ds.drawPart === "body" && orig.t1 != null && orig.p1 != null && orig.t2 != null && orig.p2 != null) {
        updated = { ...orig, t1: orig.t1 + dt, p1: orig.p1 + dp, t2: orig.t2 + dt, p2: orig.p2 + dp };
      } else if (ds.drawPart === "p1") {
        updated = { ...orig, t1: curT, p1: curP };
      } else if (ds.drawPart === "p2") {
        updated = { ...orig, t2: curT, p2: curP };
      } else if (ds.drawPart === "dp" && orig.type === "channel") {
        updated = { ...orig, dp: (orig.dp || 0) + dp };
      } else if (ds.drawPart === "c12") {
        updated = { ...orig, t1: curT, p2: curP };
      } else if (ds.drawPart === "c21") {
        updated = { ...orig, t2: curT, p1: curP };
      }
      const nextList = drawingsRef.current.map((d, idx) => (idx === ds.drawIdx ? updated : d));
      drawingsRef.current = nextList;
      setDrawings(nextList);
      scheduleDraw();
      return;
    }

    // Hover feedback
    hovRpRef.current = hitRpControl(x, y, m, rpRectsRef.current, rpPosRef.current, rpOrdsRef.current);
    const hd = hitDrawingDetail(x, y, m, drawingsRef.current, symRef.current);
    hovDRef.current = hd ? hd.idx : -1;
    scheduleDraw();
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ds = dragStateRef.current;
    if (ds?.mode === "draw") {
      saveJSON(DK, drawingsRef.current);
    }
    dragStateRef.current = null;
    dragRpRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    scheduleDraw();
  };

  const handleCanvasPointerLeave = () => {
    if (!dragStateRef.current) {
      hxRef.current = null;
      hyRef.current = null;
      hovDRef.current = -1;
      hovRpRef.current = null;
      scheduleDraw();
    }
  };

  const handleCanvasWheel = () => {
    vSRef.current = 0;
    vCRef.current = calcLockedVC(cutIRef.current);
    scheduleDraw();
  };

  const handleCanvasContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const { x, y } = getLocalXY(e);
    const m = metricsRef.current;
    if (!m || !candlesRef.current.length) return;
    const price = m.y2P(y);
    const barIdx = Math.max(0, Math.min(candlesRef.current.length - 1, Math.floor(vSRef.current + (x / Math.max(1, m.pW)) * vCRef.current)));
    setCtxMenu({ x: e.clientX, y: e.clientY, price, barIdx });
  };

  // CSV candle file load
  const handleLoadCSV = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseCandlesCSV(String(reader.result || ""), tfRef.current);
      if (!parsed.length) {
        toast("CSV에서 유효한 OHLC 캔들을 찾지 못했습니다.", "err");
        return;
      }
      candlesRef.current = parsed;
      setCandleCount(parsed.length);
      setDataSource("csv");
      dataSourceRef.current = "csv";
      setApiUrl("");
      apiUrlRef.current = "";
      setHasMorePast(false);
      setNotice(null);
      fitTail(parsed.length - 1, 120);
      toast(`CSV 캔들 ${parsed.length}개를 불러왔습니다.`, "ok");
    };
    reader.readAsText(file);
  };

  const handleExportTradesCSV = () => {
    const rows = [
      ["openTime", "closeTime", "date", "symbol", "side", "usedLev", "entry", "exit", "pct", "memo"].join(","),
      ...appState.trades.map((t) =>
        [
          t.openTime,
          t.closeTime,
          t.date,
          t.symbol,
          t.side,
          t.usedLev,
          t.entry ?? "",
          t.exit ?? "",
          t.pct,
          `"${(t.memo || "").replace(/"/g, '""')}"`,
        ].join(","),
      ),
    ];
    const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `trades_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast("매매 내역 CSV를 내려받았습니다.", "ok");
  };

  const handleRestoreJSON = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const payload = parseBackupJSON(String(reader.result || ""));
      if (!payload) {
        toast("올바른 백업 JSON 파일이 아닙니다.", "err");
        return;
      }
      persistAppState(() => payload.state);
      persistArchive(() => payload.archive);
      persistDrawings(payload.drawings, false);
      toast("백업 데이터를 복원했습니다.", "ok");
      setModal(null);
    };
    reader.readAsText(file);
  };

  // Computed derived values for UI
  const sessions = useMemo(
    () => (listMode === "real" ? [] : buildArchSessions(archive, listMode, tz)),
    [archive, listMode, tz],
  );

  const livePct = useMemo(() => {
    if (!rpPos || !candlesRef.current.length) return null;
    const bar = candlesRef.current[Math.min(candlesRef.current.length - 1, Math.max(0, cutIRender))];
    if (!bar) return null;
    return calcNetPct(rpPos.side, rpPos.entry, bar.close, rpPos.lev, appState.feeRate);
  }, [rpPos, cutIRender, candleCount, appState.feeRate]);

  const liveEquityBal = useMemo(() => {
    const base = gameMode ? appState.gameBal : rpBal;
    if (livePct == null) return base;
    return Math.max(0, base * (1 + livePct / 100));
  }, [gameMode, appState.gameBal, rpBal, livePct]);

  const symbolDrawingCount = useMemo(
    () => drawings.filter((d) => d.symbol === symbol).length,
    [drawings, symbol],
  );

  const selectedDrawing = selectedDrawingIdx >= 0 && drawings[selectedDrawingIdx] ? drawings[selectedDrawingIdx] : null;
  const activeLevForUI = gameMode ? appState.gameLev : REVIEW_FIXED_LEV;

  return (
    <div className={`h-dvh overflow-hidden bg-[#070709] text-[#f4f4f5] flex flex-col ${isFs ? "shell-fs" : ""}`}>
      {/* Minimal Top Banner when not fullscreen */}
      {!isFs && (
        <div className="shrink-0 p-2 pb-1.5">
          <TitleBanner
            gameMode={gameMode}
            gameBal={appState.gameBal}
            rpBal={rpBal}
            liveEquityBal={liveEquityBal}
            rvSess={rvSess}
            hasPos={!!rpPos}
            gameBest={appState.gameBest}
            chalRecords={appState.chalRecords}
            pinnedChalKey={appState.pinnedChalKey}
            tz={tz}
            flashing={bannerFlash}
            onOpenChallengeBoard={() => setModal("matrix")}
          />
        </div>
      )}

      {/* Main Chart Workstation */}
      <div className={`flex-1 min-h-0 flex flex-col ${isFs ? "" : "mx-2 mb-2 rounded-xl border border-[#1c1c22] overflow-hidden bg-[#08080b]"}`}>
        <div className="flex flex-1 min-h-0 relative">
          <TradeSidebar
            open={leftOpen}
            onClose={() => setLeftOpen(false)}
            listMode={listMode}
            onSetListMode={(m) => {
              setListMode(m);
              setOpenSessionId(null);
            }}
            tpFilter={tpFilter}
            onSetTpFilter={setTpFilter}
            trades={appState.trades}
            selTradeIdx={selTradeIdx}
            onSelectTrade={handleSelectRealTrade}
            onDeleteRealBatch={(startIdx, endIdx) => {
              persistAppState((prev) => ({
                ...prev,
                trades: prev.trades.filter((_, i) => i < startIdx || i >= endIdx),
              }));
              setSelTradeIdx(null);
              toast(`실제 매매 #${startIdx + 1}~#${endIdx} (1판)을 삭제했습니다.`, "info");
            }}
            sessions={sessions}
            openSessionId={openSessionId}
            selectedSessionId={selectedSessionId}
            onSelectSession={setSelectedSessionId}
            onOpenSession={setOpenSessionId}
            onCloseSessionView={() => setOpenSessionId(null)}
            onDeleteSession={(id) => {
              persistArchive((prev) => {
                const key = listMode === "game" ? "games" : "reviews";
                const nextMeta = { ...prev.sessMeta };
                delete nextMeta[id];
                return {
                  ...prev,
                  [key]: prev[key].filter((r) => r.sessionId !== id),
                  sessMeta: nextMeta,
                };
              });
              if (openSessionId === id) setOpenSessionId(null);
              toast("선택한 세트 기록을 삭제했습니다.", "info");
            }}
            onDeleteSessions={(ids) => {
              const idSet = new Set(ids);
              persistArchive((prev) => {
                const key = listMode === "game" ? "games" : "reviews";
                const nextMeta = { ...prev.sessMeta };
                ids.forEach((id) => delete nextMeta[id]);
                return {
                  ...prev,
                  [key]: prev[key].filter((r) => !r.sessionId || !idSet.has(r.sessionId)),
                  sessMeta: nextMeta,
                };
              });
              if (openSessionId && idSet.has(openSessionId)) setOpenSessionId(null);
              toast("선택한 100매매 1판 기록을 삭제했습니다.", "info");
            }}
            onClearArchive={() => {
              persistArchive((prev) => ({
                ...prev,
                reviews: listMode === "review" ? [] : prev.reviews,
                games: listMode === "game" ? [] : prev.games,
                curRvSessId: listMode === "review" ? newArchSessId("review") : prev.curRvSessId,
                curGmSessId: listMode === "game" ? newArchSessId("game") : prev.curGmSessId,
              }));
              setOpenSessionId(null);
              toast("아카이브 기록을 초기화했습니다.", "info");
            }}
            selArchIdx={selArchIdx}
            onSelectArchRec={(idx) => handleSelectArchiveRec(listMode === "game" ? "game" : "review", idx)}
            onDeleteArchRec={(idx) => {
              persistArchive((prev) => {
                const key = listMode === "game" ? "games" : "reviews";
                return { ...prev, [key]: prev[key].filter((_, i) => i !== idx) };
              });
              toast("기록을 삭제했습니다.", "info");
            }}
            tz={tz}
            feeRate={appState.feeRate}
            onOpenPaste={() => setModal("paste")}
            onOpenAdd={() => setModal("add")}
            onLoadCSV={handleLoadCSV}
            onOpenBackup={() => setModal("backup")}
            onOpenShortcuts={() => setModal("shortcuts")}
            onToggleFS={() => setIsFs((v) => !v)}
          />

          {/* Interactive Canvas Container */}
          <div
            ref={canvasWrapRef}
            className="flex-1 min-w-0 relative bg-[#08080b] overflow-hidden"
          >
            <canvas
              ref={canvasRef}
              data-testid="chart-canvas"
              aria-label="캔들 차트 및 매매 복기 캔버스"
              className={`block w-full h-full touch-none ${
                tool === "cursor" ? "cursor-crosshair" : tool === "eraser" ? "cursor-not-allowed" : "cursor-crosshair"
              }`}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerLeave={handleCanvasPointerLeave}
              onWheel={handleCanvasWheel}
              onContextMenu={handleCanvasContextMenu}
              onDoubleClick={() => setModal("paste")}
            />

            {/* Floating minimal top-left status HUD & collapsed panel toggles */}
            <div className="absolute top-2 left-2.5 flex flex-wrap items-center gap-2 text-[11px] font-mono-num">
              {!leftOpen && (
                <button
                  type="button"
                  onClick={() => setLeftOpen(true)}
                  aria-label="좌측 매매 목록 열기"
                  title="좌측 매매 목록 열기"
                  className="inline-flex items-center justify-center w-7 h-7 rounded border border-[#2a2a36] bg-[#101016]/90 text-zinc-300 hover:text-white hover:border-zinc-500"
                >
                  <PanelLeft className="w-3.5 h-3.5" />
                </button>
              )}
              <span className="pointer-events-none font-bold text-zinc-100 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                {symbol} · {tf}
              </span>
              {gameMode && (
                <span className="pointer-events-none px-1.5 py-0.5 rounded bg-purple-600/80 text-white text-[10px] font-sans font-semibold">
                  랜덤게임 {activeLevForUI}x
                </span>
              )}
              {reviewPracticing && (
                <span className="pointer-events-none px-1.5 py-0.5 rounded bg-sky-600/80 text-white text-[10px] font-sans font-semibold">
                  블라인드 복기 10x
                </span>
              )}
              {dataSource === "sim" && (
                <span className="pointer-events-none px-1.5 py-0.5 rounded border border-amber-500/40 bg-amber-950/80 text-amber-200 text-[10px] font-sans">
                  오프라인 시뮬레이션
                </span>
              )}
              {loading && (
                <span className="pointer-events-none px-1.5 py-0.5 rounded bg-zinc-900/90 text-amber-300 text-[10px] font-sans">
                  불러오는 중...
                </span>
              )}
            </div>

            {!rightOpen && (
              <button
                type="button"
                onClick={() => setRightOpen(true)}
                aria-label="우측 패널 열기"
                title="우측 패널 열기 (종목 변경·게임 설정)"
                className="absolute top-2 right-2 inline-flex items-center gap-1 px-2 h-7 rounded border border-[#2a2a36] bg-[#101016]/90 text-[11px] font-medium text-zinc-200 hover:text-white hover:border-zinc-500"
              >
                <PanelRight className="w-3.5 h-3.5" />
                종목/설정
              </button>
            )}
          </div>

          <RightPanel
            open={rightOpen}
            onClose={() => setRightOpen(false)}
            symbol={symbol}
            symbolInput={symbolInput}
            onSymbolChange={(v) => setSymbolInput(v)}
            onSymbolSubmit={(s) => void loadMarketData(s, tf, Date.now())}
            onTzChange={(nextTz) => setTz(nextTz)}
            tz={tz}
            listMode={listMode}
            onSetListMode={(m) => {
              setListMode(m);
              setOpenSessionId(null);
            }}
            trades={appState.trades}
            reviews={archive.reviews}
            games={archive.games}
            feeRate={appState.feeRate}
            onStartRandomGame={() => void startRandomGame()}
            onResetRun={() => resetRun()}
            onOpenAnalytics={() => setModal("analytics")}
            onOpenReport={() => setModal("report")}
          />
        </div>
      </div>

      {/* Right-click context menu on canvas */}
      {ctxMenu && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => setCtxMenu(null)}
          onContextMenu={(e) => {
            e.preventDefault();
            setCtxMenu(null);
          }}
        >
          <div
            className="fixed z-50 min-w-[180px] rounded-lg border border-[#2c2c38] bg-[#111117] py-1 shadow-2xl text-xs text-zinc-200"
            style={{
              left: Math.min(ctxMenu.x, window.innerWidth - 196),
              top: Math.min(ctxMenu.y, window.innerHeight - 300),
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-3 py-1 text-[10px] font-mono-num text-zinc-500 border-b border-[#1d1d26]">
              가격 {fPr(ctxMenu.price)}
            </div>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(String(ctxMenu.price));
                toast(`가격 복사됨: ${fPr(ctxMenu.price)}`, "info");
                setCtxMenu(null);
              }}
              className="w-full text-left px-3 py-1.5 hover:bg-[#1b1b24]"
            >
              가격 복사
            </button>
            <button
              type="button"
              onClick={() => {
                placeLimitOrder("LONG", ctxMenu.price);
                setCtxMenu(null);
              }}
              className="w-full text-left px-3 py-1.5 hover:bg-sky-500/15 text-sky-300"
            >
              지정가 롱
            </button>
            <button
              type="button"
              onClick={() => {
                placeLimitOrder("SHORT", ctxMenu.price);
                setCtxMenu(null);
              }}
              className="w-full text-left px-3 py-1.5 hover:bg-orange-500/15 text-orange-300"
            >
              지정가 숏
            </button>
            <button
              type="button"
              onClick={() => {
                setModal("paste");
                setCtxMenu(null);
              }}
              className="w-full text-left px-3 py-1.5 hover:bg-[#1b1b24]"
            >
              내역 붙여넣기
            </button>
          </div>
        </div>
      )}

      {/* Modals */}
      <PasteTradesModal
        open={modal === "paste"}
        feeRate={appState.feeRate}
        onClose={() => setModal(null)}
        onImport={(imported, overwrite, sortAsc) => {
          persistAppState((prev) => {
            const combined = overwrite ? [...imported] : [...prev.trades, ...imported];
            if (sortAsc) {
              combined.sort((a, b) => (a.openTime || a.date).localeCompare(b.openTime || b.date));
            }
            return { ...prev, trades: combined };
          });
          setListMode("real");
          toast(`매매 내역 ${imported.length}건을 반영했습니다.`, "ok");
        }}
      />

      <AddTradeModal
        open={modal === "add"}
        defaultSymbol={symbol}
        feeRate={appState.feeRate}
        onClose={() => setModal(null)}
        onAdd={(trade) => {
          persistAppState((prev) => ({ ...prev, trades: [...prev.trades, trade] }));
          setListMode("real");
          toast("매매 1건을 추가했습니다.", "ok");
        }}
      />

      <BackupModal
        open={modal === "backup"}
        tradeCount={appState.trades.length}
        reviewCount={archive.reviews.length}
        gameCount={archive.games.length}
        drawingCount={drawings.length}
        onClose={() => setModal(null)}
        onExportJSON={() => {
          exportBackupJSON(appState, archive, drawings);
          toast("JSON 백업 파일을 내려받았습니다.", "ok");
        }}
        onRestoreFile={handleRestoreJSON}
      />

      <ShortcutsModal open={modal === "shortcuts"} onClose={() => setModal(null)} />

      <MatrixModal
        open={modal === "matrix"}
        chalRecords={appState.chalRecords}
        pinnedChalKey={appState.pinnedChalKey}
        activeLev={30}
        activeLiq={30}
        onSelectCondition={() => {
          persistAppState((prev) => ({ ...prev, gameLev: 30, liqPct: 30 }));
          toast("공식 조건: 30x / 청산 -30%", "info");
        }}
        onStartFreshRun={() => {
          setGameMode(true);
          gameModeRef.current = true;
          resetRun(30, 30);
          void startRandomGame();
        }}
        onTogglePin={(key) => {
          persistAppState((prev) => ({
            ...prev,
            pinnedChalKey: prev.pinnedChalKey === key ? null : key,
          }));
        }}
        onResetRecords={() => {
          persistAppState((prev) => ({ ...prev, chalRecords: {}, pinnedChalKey: null }));
          toast("공식 최고기록을 초기화했습니다.", "info");
        }}
        onClose={() => setModal(null)}
      />

      <ModalShell open={modal === "analytics"} title="실전 vs 연습 비교 분석" onClose={() => setModal(null)} wide>
        <AnalyticsSection
          listMode={listMode}
          trades={appState.trades}
          reviews={archive.reviews}
          games={archive.games}
          feeRate={appState.feeRate}
          chalRecords={appState.chalRecords}
          pinnedChalKey={appState.pinnedChalKey}
          gameLev={30}
          liqPct={30}
          onSelectCondition={() => {
            persistAppState((prev) => ({ ...prev, gameLev: 30, liqPct: 30 }));
            toast("공식 조건: 30x / 청산 -30%", "info");
          }}
          onStartFreshRun={() => {
            setGameMode(true);
            gameModeRef.current = true;
            resetRun(30, 30);
            setModal(null);
            void startRandomGame();
          }}
          onTogglePin={(key) => {
            persistAppState((prev) => ({
              ...prev,
              pinnedChalKey: prev.pinnedChalKey === key ? null : key,
            }));
          }}
          onResetRecords={() => {
            persistAppState((prev) => ({ ...prev, chalRecords: {}, pinnedChalKey: null }));
            toast("공식 최고기록을 초기화했습니다.", "info");
          }}
          onOpenFullscreenMatrix={() => setModal("matrix")}
        />
      </ModalShell>

      <ModalShell open={modal === "report"} title="상세 매매 · 연습 리포트" onClose={() => setModal(null)} wide>
        <ReportTabs
          trades={appState.trades}
          reviews={archive.reviews}
          games={archive.games}
          feeRate={appState.feeRate}
          tz={tz}
          gameBest={appState.gameBest}
          onJumpRealTrade={(idx) => {
            handleSelectRealTrade(idx);
            setModal(null);
          }}
          onDeleteRealTrade={(idx) => {
            persistAppState((prev) => ({ ...prev, trades: prev.trades.filter((_, i) => i !== idx) }));
            if (selTradeIdx === idx) setSelTradeIdx(null);
            toast("매매 내역을 삭제했습니다.", "info");
          }}
          onUpdateRealMemo={(idx, memo) => {
            persistAppState((prev) => ({
              ...prev,
              trades: prev.trades.map((t, i) => (i === idx ? { ...t, memo } : t)),
            }));
          }}
          onClearRealTrades={() => {
            persistAppState((prev) => ({ ...prev, trades: [] }));
            setSelTradeIdx(null);
            toast("실제 매매 내역을 전체 삭제했습니다.", "info");
          }}
          onExportTradesCSV={handleExportTradesCSV}
          onJumpPractice={(kind, idx) => {
            handleSelectArchiveRec(kind, idx);
            setModal(null);
          }}
          onDeletePractice={(kind, idx) => {
            persistArchive((prev) => {
              const key = kind === "game" ? "games" : "reviews";
              return { ...prev, [key]: prev[key].filter((_, i) => i !== idx) };
            });
            toast("기록을 삭제했습니다.", "info");
          }}
          onClearGames={(resetHall) => {
            persistArchive((prev) => ({
              ...prev,
              games: [],
              curGmSessId: newArchSessId("game"),
            }));
            persistAppState((prev) => ({
              ...prev,
              games: [],
              gameBal: FIXED_SEED,
              gameBest: resetHall ? defBest(FIXED_SEED) : prev.gameBest,
            }));
            toast("게임 기록 및 명예의 전당을 초기화했습니다.", "info");
          }}
        />
      </ModalShell>

      {/* Non-blocking Toast notifications */}
      <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 pointer-events-none" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`px-3.5 py-2 rounded-lg border text-xs font-medium shadow-xl backdrop-blur-sm ${
              t.tone === "ok"
                ? "border-emerald-500/50 bg-emerald-950/90 text-emerald-100"
                : t.tone === "warn"
                  ? "border-amber-500/50 bg-amber-950/90 text-amber-100"
                  : t.tone === "err"
                    ? "border-rose-500/50 bg-rose-950/90 text-rose-100"
                    : "border-[#2e2e3d] bg-[#14141c]/95 text-zinc-100"
            }`}
          >
            {t.msg}
          </div>
        ))}
      </div>
    </div>
  );
}
