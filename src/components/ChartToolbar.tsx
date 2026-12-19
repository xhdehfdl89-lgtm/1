import {
  ChevronLeft,
  ChevronRight,
  Eraser,
  Eye,
  Minus,
  MousePointer2,
  PanelLeft,
  PanelRight,
  Plus,
  RefreshCw,
  SkipBack,
  SkipForward,
  Square,
  Trash2,
  TrendingUp,
  Undo2,
  SlidersHorizontal,
  GitCommitHorizontal,
} from "lucide-react";
import type {
  ActivePosition,
  ChartOverlayPrefs,
  DataSourceKind,
  DrawTool,
  PendingOrder,
  Timeframe,
} from "../engine/types";
import { TIMEFRAMES, fP } from "../engine/pure";

const DRAW_COLORS = [
  { hex: "#f5b82e", label: "황금" },
  { hex: "#38bdf8", label: "하늘" },
  { hex: "#00c087", label: "초록" },
  { hex: "#ff495f", label: "빨강" },
  { hex: "#c084fc", label: "보라" },
];

export interface ChartToolbarProps {
  leftOpen: boolean;
  rightOpen: boolean;
  onToggleLeft: () => void;
  onToggleRight: () => void;
  tf: Timeframe;
  onSelectTf: (tf: Timeframe) => void;
  tool: DrawTool;
  onSelectTool: (tool: DrawTool) => void;
  drawColor: string;
  onSelectColor: (color: string) => void;
  canUndoDrawing: boolean;
  drawingCountForSymbol: number;
  onUndoDrawing: () => void;
  onClearSymbolDrawings: () => void;
  overlays: ChartOverlayPrefs;
  onToggleOverlay: (key: keyof ChartOverlayPrefs) => void;
  dataSource: DataSourceKind;
  loading: boolean;
  notice?: string | null;
  onRetryLive: () => void;
  // Navigation & practice state
  tradeIdx: number | null;
  tradeTotal: number;
  onPrevTrade: () => void;
  onNextTrade: () => void;
  gameMode: boolean;
  reviewPracticing: boolean;
  busted: boolean;
  rpPos: ActivePosition | null;
  rpOrds: PendingOrder[];
  livePct: number | null;
  atLatestBar: boolean;
  hasCandles: boolean;
  onStartReview: () => void;
  onOpenMarket: (side: "LONG" | "SHORT") => void;
  onPlaceLimit: (side: "LONG" | "SHORT") => void;
  onStepBar: (dir: 1 | -1) => void;
  onCloseOrCancel: () => void;
  onRevealAnswer: () => void;
  onJumpLatest: () => void;
  onLoadOlder?: () => void;
  hasMorePast?: boolean;
}

export function ChartToolbar({
  leftOpen,
  rightOpen,
  onToggleLeft,
  onToggleRight,
  tf,
  onSelectTf,
  tool,
  onSelectTool,
  drawColor,
  onSelectColor,
  canUndoDrawing,
  drawingCountForSymbol,
  onUndoDrawing,
  onClearSymbolDrawings,
  overlays,
  onToggleOverlay,
  dataSource,
  loading,
  notice,
  onRetryLive,
  tradeIdx,
  tradeTotal,
  onPrevTrade,
  onNextTrade,
  gameMode,
  reviewPracticing,
  busted,
  rpPos,
  rpOrds,
  livePct,
  atLatestBar,
  hasCandles,
  onStartReview,
  onOpenMarket,
  onPlaceLimit,
  onStepBar,
  onCloseOrCancel,
  onRevealAnswer,
  onJumpLatest,
  onLoadOlder,
  hasMorePast,
}: ChartToolbarProps) {
  const sourceMeta: Record<DataSourceKind, { label: string; cls: string }> = {
    fapi: { label: "Binance 선물", cls: "text-emerald-300 border-emerald-500/35 bg-emerald-500/10" },
    spot: { label: "Binance 현물", cls: "text-sky-300 border-sky-500/35 bg-sky-500/10" },
    csv: { label: "CSV 데이터", cls: "text-purple-300 border-purple-500/35 bg-purple-500/10" },
    sim: { label: "오프라인 시뮬레이션", cls: "text-amber-300 border-amber-500/40 bg-amber-500/12" },
    none: { label: "대기 중", cls: "text-zinc-400 border-zinc-700 bg-zinc-900" },
  };
  const sm = sourceMeta[dataSource];

  const tools: Array<{ id: DrawTool; label: string; icon: typeof MousePointer2 }> = [
    { id: "cursor", label: "커서", icon: MousePointer2 },
    { id: "hline", label: "수평선", icon: Minus },
    { id: "line", label: "추세선", icon: TrendingUp },
    { id: "channel", label: "평행채널", icon: GitCommitHorizontal },
    { id: "rect", label: "박스", icon: Square },
    { id: "eraser", label: "지우개", icon: Eraser },
  ];

  const overlayBtns: Array<{ key: keyof ChartOverlayPrefs; label: string; color: string }> = [
    { key: "showEma20", label: "EMA20", color: "text-yellow-300 border-yellow-400/50 bg-yellow-400/10" },
    { key: "showEma50", label: "EMA50", color: "text-sky-300 border-sky-400/50 bg-sky-400/10" },
    { key: "showEma200", label: "EMA200", color: "text-purple-300 border-purple-400/50 bg-purple-400/10" },
    { key: "showVolume", label: "거래량", color: "text-zinc-100 border-zinc-500 bg-zinc-800" },
    { key: "showAllRealTrades", label: "전체매매", color: "text-amber-300 border-amber-500/50 bg-amber-500/10" },
  ];

  return (
    <div className="border-b border-[#1c1c22] bg-[#0b0b0f] select-none">
      {/* Row 1: Panels, Timeframe, Drawing tools, Overlays, Source */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 px-2.5 py-1.5 border-b border-[#17171d]">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleLeft}
            title="좌측 매매목록 패널 토글"
            aria-label="좌측 패널 토글"
            className={`inline-flex items-center justify-center w-7 h-7 rounded border text-xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#f5b82e] ${
              leftOpen
                ? "border-zinc-600 bg-zinc-800 text-zinc-100"
                : "border-[#23232b] bg-[#121218] text-zinc-400 hover:text-zinc-100 hover:border-zinc-600"
            }`}
          >
            <PanelLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleRight}
            title="우측 게임/설정 패널 토글"
            aria-label="우측 패널 토글"
            className={`inline-flex items-center justify-center w-7 h-7 rounded border text-xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#f5b82e] ${
              rightOpen
                ? "border-zinc-600 bg-zinc-800 text-zinc-100"
                : "border-[#23232b] bg-[#121218] text-zinc-400 hover:text-zinc-100 hover:border-zinc-600"
            }`}
          >
            <PanelRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <span className="h-4 w-px bg-[#22222b]" aria-hidden="true" />

        {/* Timeframe buttons */}
        <div className="flex items-center gap-0.5" role="group" aria-label="타임프레임 선택">
          {TIMEFRAMES.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => onSelectTf(t)}
              className={`px-2 h-7 rounded text-[11px] font-medium font-mono-num transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#f5b82e] ${
                tf === t
                  ? "bg-[#f5b82e]/18 text-[#f5b82e] border border-[#f5b82e]/50"
                  : "text-zinc-400 border border-transparent hover:bg-[#17171f] hover:text-zinc-100"
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <span className="h-4 w-px bg-[#22222b] hidden sm:inline-block" aria-hidden="true" />

        {/* Drawing tools */}
        <div className="flex items-center gap-0.5" role="group" aria-label="그리기 도구">
          {tools.map((item) => {
            const Icon = item.icon;
            const active = tool === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTool(item.id)}
                title={item.label}
                aria-label={item.label}
                aria-pressed={active}
                className={`inline-flex items-center justify-center w-7 h-7 rounded border transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#f5b82e] ${
                  active
                    ? "bg-[#38bdf8]/18 text-[#38bdf8] border-[#38bdf8]/50"
                    : "border-transparent text-zinc-400 hover:bg-[#17171f] hover:text-zinc-100"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
              </button>
            );
          })}
          <div className="flex items-center gap-1 px-1.5" role="group" aria-label="선 색상">
            {DRAW_COLORS.map((c) => (
              <button
                key={c.hex}
                type="button"
                onClick={() => onSelectColor(c.hex)}
                title={`색상: ${c.label}`}
                aria-label={`색상 ${c.label}`}
                className={`w-3.5 h-3.5 rounded-full transition-transform ${
                  drawColor === c.hex ? "ring-2 ring-white scale-110" : "opacity-65 hover:opacity-100"
                }`}
                style={{ backgroundColor: c.hex }}
              />
            ))}
          </div>
          <button
            type="button"
            disabled={!canUndoDrawing}
            onClick={onUndoDrawing}
            title="그리기 실행취소 (Ctrl+Z)"
            aria-label="그리기 실행취소"
            className="inline-flex items-center justify-center w-7 h-7 rounded text-zinc-400 hover:bg-[#17171f] hover:text-zinc-100 disabled:opacity-30 disabled:pointer-events-none"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={drawingCountForSymbol === 0}
            onClick={onClearSymbolDrawings}
            title="현재 종목 그림 모두 삭제"
            aria-label="그림 모두 삭제"
            className="inline-flex items-center justify-center w-7 h-7 rounded text-zinc-400 hover:bg-rose-500/15 hover:text-rose-300 disabled:opacity-30 disabled:pointer-events-none"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <span className="h-4 w-px bg-[#22222b] hidden lg:inline-block" aria-hidden="true" />

        {/* Overlay toggles */}
        <div className="flex items-center gap-1" role="group" aria-label="지표 및 오버레이">
          <SlidersHorizontal className="w-3 h-3 text-zinc-500 mr-0.5 hidden sm:inline" />
          {overlayBtns.map((btn) => {
            const on = overlays[btn.key];
            return (
              <button
                key={btn.key}
                type="button"
                onClick={() => onToggleOverlay(btn.key)}
                aria-pressed={on}
                className={`px-1.5 h-6 rounded border text-[10px] font-medium transition-colors whitespace-nowrap ${
                  on
                    ? btn.color
                    : "border-[#22222b] bg-[#101016] text-zinc-500 hover:text-zinc-200 hover:border-zinc-600"
                }`}
              >
                {btn.label}
              </button>
            );
          })}
        </div>

        {/* Right: Data source badge */}
        <div className="ml-auto flex items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 px-2 h-6 rounded border text-[10px] font-medium whitespace-nowrap ${sm.cls}`}
            title={notice || undefined}
          >
            {loading ? "불러오는 중..." : sm.label}
          </span>
          {(dataSource === "sim" || dataSource === "none") && (
            <button
              type="button"
              onClick={onRetryLive}
              disabled={loading}
              className="inline-flex items-center gap-1 px-2 h-6 rounded border border-[#2c2c38] bg-[#14141b] hover:bg-[#1e1e28] text-[10px] text-zinc-200 disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
              재시도
            </button>
          )}
        </div>
      </div>

      {/* Row 2: Quick Practice Controls & Trade Navigation */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 px-2.5 py-1.5">
        {/* Quick order / replay controls */}
        <div className="flex flex-wrap items-center gap-1">
          {!gameMode && !reviewPracticing && (
            <button
              type="button"
              onClick={onStartReview}
              disabled={!hasCandles}
              className="inline-flex items-center gap-1 px-2.5 h-7 rounded border border-sky-500/45 bg-sky-500/15 hover:bg-sky-500/25 text-[11px] font-semibold text-sky-200 disabled:opacity-40 whitespace-nowrap"
            >
              <Eye className="w-3.5 h-3.5" />
              복기연습 (W)
            </button>
          )}

          <button
            type="button"
            onClick={() => onOpenMarket("LONG")}
            disabled={!hasCandles || busted}
            className="inline-flex items-center gap-1 px-2.5 h-7 rounded border border-[#00c087]/50 bg-[#00c087]/15 hover:bg-[#00c087]/25 text-[11px] font-semibold text-[#5eead4] disabled:opacity-35 whitespace-nowrap"
          >
            <Plus className="w-3 h-3" />
            시장가 롱
          </button>
          <button
            type="button"
            onClick={() => onOpenMarket("SHORT")}
            disabled={!hasCandles || busted}
            className="inline-flex items-center gap-1 px-2.5 h-7 rounded border border-[#ff495f]/50 bg-[#ff495f]/15 hover:bg-[#ff495f]/25 text-[11px] font-semibold text-[#fda4af] disabled:opacity-35 whitespace-nowrap"
          >
            <Plus className="w-3 h-3" />
            시장가 숏
          </button>
          <button
            type="button"
            onClick={() => onPlaceLimit("LONG")}
            disabled={!hasCandles || busted || !!rpPos}
            title="현재가 아래에 지정가 롱 배치 (↑ 키)"
            className="px-2 h-7 rounded border border-sky-500/35 bg-[#111720] hover:bg-sky-500/15 text-[11px] text-sky-300 disabled:opacity-35 whitespace-nowrap"
          >
            지정가 롱
          </button>
          <button
            type="button"
            onClick={() => onPlaceLimit("SHORT")}
            disabled={!hasCandles || busted || !!rpPos}
            title="현재가 위에 지정가 숏 배치 (↓ 키)"
            className="px-2 h-7 rounded border border-orange-500/35 bg-[#1d1410] hover:bg-orange-500/15 text-[11px] text-orange-300 disabled:opacity-35 whitespace-nowrap"
          >
            지정가 숏
          </button>

          <span className="h-4 w-px bg-[#22222b] mx-0.5 hidden sm:inline-block" aria-hidden="true" />

          <button
            type="button"
            onClick={() => onStepBar(-1)}
            disabled={!hasCandles}
            title="이전 봉 (-1봉, [ 또는 ,)"
            className="inline-flex items-center gap-1 px-2 h-7 rounded border border-[#262630] bg-[#14141b] hover:bg-[#1e1e28] text-[11px] text-zinc-200 disabled:opacity-35 whitespace-nowrap"
          >
            <SkipBack className="w-3 h-3" />
            -1봉
          </button>
          <button
            type="button"
            onClick={() => onStepBar(1)}
            disabled={!hasCandles || busted}
            title="다음 봉 (+1봉, Space 또는 ] 또는 .)"
            className="inline-flex items-center gap-1 px-2.5 h-7 rounded border border-[#f5b82e]/45 bg-[#f5b82e]/14 hover:bg-[#f5b82e]/24 text-[11px] font-semibold text-[#f5b82e] disabled:opacity-35 whitespace-nowrap"
          >
            +1봉
            <SkipForward className="w-3 h-3" />
          </button>

          {(rpPos || rpOrds.length > 0) && (
            <button
              type="button"
              onClick={onCloseOrCancel}
              className="px-2.5 h-7 rounded border border-rose-500/50 bg-rose-500/18 hover:bg-rose-500/28 text-[11px] font-semibold text-rose-200 whitespace-nowrap font-mono-num"
            >
              {rpPos ? `청산${livePct != null ? ` ${fP(livePct)}` : ""}` : `예약취소 (${rpOrds.length})`}
            </button>
          )}

          {reviewPracticing && (
            <button
              type="button"
              onClick={onRevealAnswer}
              className="px-2.5 h-7 rounded border border-amber-400/50 bg-amber-400/15 hover:bg-amber-400/25 text-[11px] font-semibold text-amber-200 whitespace-nowrap"
            >
              정답 보기
            </button>
          )}
        </div>

        {/* Right: Older candles / Latest / Trade Prev-Next */}
        <div className="ml-auto flex items-center gap-1.5">
          {hasMorePast && onLoadOlder && (
            <button
              type="button"
              onClick={onLoadOlder}
              disabled={loading}
              className="px-2 h-6 rounded border border-[#262630] bg-[#121218] hover:bg-[#1b1b24] text-[10px] text-zinc-300 whitespace-nowrap"
            >
              과거 더보기
            </button>
          )}
          {!atLatestBar && (
            <button
              type="button"
              onClick={onJumpLatest}
              className="px-2 h-6 rounded border border-emerald-500/40 bg-emerald-500/12 hover:bg-emerald-500/22 text-[10px] text-emerald-300 whitespace-nowrap"
            >
              최신 봉 이동
            </button>
          )}
          {tradeTotal > 0 && !gameMode && (
            <div className="inline-flex items-center gap-1 bg-[#121218] border border-[#23232d] rounded h-7 px-1">
              <button
                type="button"
                onClick={onPrevTrade}
                aria-label="이전 매매"
                className="p-0.5 text-zinc-400 hover:text-zinc-100"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-mono-num text-zinc-200 px-1">
                {tradeIdx != null ? tradeIdx + 1 : "-"}/{tradeTotal}
              </span>
              <button
                type="button"
                onClick={onNextTrade}
                aria-label="다음 매매"
                className="p-0.5 text-zinc-400 hover:text-zinc-100"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Offline simulation notice bar */}
      {notice && dataSource === "sim" && (
        <div className="px-3 py-1 bg-amber-500/8 border-t border-amber-500/20 text-[11px] text-amber-200/90 flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button
            type="button"
            onClick={onRetryLive}
            className="underline underline-offset-2 text-amber-300 hover:text-amber-100 shrink-0"
          >
            실시간 재연결
          </button>
        </div>
      )}
    </div>
  );
}
