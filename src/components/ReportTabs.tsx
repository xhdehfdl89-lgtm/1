import { useMemo, useState } from "react";
import { Download, RotateCcw, Search, Trash2, Trophy } from "lucide-react";
import type { GameBest, PracticeRecord, TimezoneMode, Trade } from "../engine/types";
import {
  FIXED_SEED,
  LEVS,
  SEEDS,
  analyzeLevData,
  calcSummaryStats,
  fM,
  fP,
  fPr,
  fSeed,
  fmtFullTime,
  pnlClass,
  resolveEffectiveLev,
} from "../engine/pure";
import { DualLineChart } from "./AnalyticsSection";

type ReportTab = "trades" | "lev" | "review" | "game";
type LevSource = "real" | "review" | "game";
type ReviewFilter = "all" | "target" | "free";

export interface ReportTabsProps {
  trades: Trade[];
  reviews: PracticeRecord[];
  games: PracticeRecord[];
  feeRate: number;
  tz: TimezoneMode;
  gameBest: GameBest;
  onJumpRealTrade: (idx: number) => void;
  onDeleteRealTrade: (idx: number) => void;
  onUpdateRealMemo: (idx: number, memo: string) => void;
  onClearRealTrades: () => void;
  onExportTradesCSV: () => void;
  onJumpPractice: (kind: "review" | "game", idx: number) => void;
  onDeletePractice: (kind: "review" | "game", idx: number) => void;
  onClearGames: (resetHallOfFame: boolean) => void;
}

function LeverageCurveSVG({
  bR,
  bestLev,
  lLim,
}: {
  bR: number[];
  bestLev: number;
  lLim: number;
}) {
  const W = 540;
  const H = 160;
  const pL = 50;
  const pR = 16;
  const pT = 14;
  const pB = 24;
  const iW = W - pL - pR;
  const iH = H - pT - pB;

  const maxX = Math.max(5, Math.min(50, isFinite(lLim) ? Math.ceil(lLim) : 30));
  const pts: Array<{ x: number; y: number }> = [];
  for (let lv = 1; lv <= maxX; lv += 0.5) {
    let eq = 1;
    for (let i = 0; i < bR.length; i++) {
      eq *= 1 + bR[i] * lv;
      if (eq <= 0) {
        eq = 0;
        break;
      }
    }
    pts.push({ x: lv, y: (eq - 1) * 100 });
  }

  const mn = Math.min(-100, ...pts.map((p) => p.y));
  const mx = Math.max(20, ...pts.map((p) => p.y));
  const rng = Math.max(10, mx - mn);

  const xOf = (lv: number) => pL + ((lv - 1) / Math.max(1, maxX - 1)) * iW;
  const yOf = (val: number) => pT + (1 - (val - mn) / rng) * iH;

  const path = pts
    .map((p, i) => `${i === 0 ? "M" : "L"}${xOf(p.x).toFixed(1)},${yOf(p.y).toFixed(1)}`)
    .join(" ");

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block" role="img" aria-label="배율별 수익률 곡선">
      {[0, 0.5, 1].map((r, i) => {
        const val = mn + rng * (1 - r);
        const y = yOf(val);
        return (
          <g key={i}>
            <line x1={pL} y1={y} x2={W - pR} y2={y} stroke="#1d1d26" />
            <text x={pL - 6} y={y + 3.5} textAnchor="end" fill="#71717a" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
              {Math.round(val)}%
            </text>
          </g>
        );
      })}
      <line x1={pL} y1={yOf(0)} x2={W - pR} y2={yOf(0)} stroke="#3f3f46" strokeDasharray="3 3" />
      {pts.length > 1 && <path d={path} fill="none" stroke="#f5b82e" strokeWidth="2" />}
      {bestLev >= 1 && bestLev <= maxX && (() => {
        let eq = 1;
        for (let i = 0; i < bR.length; i++) {
          eq *= 1 + bR[i] * bestLev;
          if (eq <= 0) {
            eq = 0;
            break;
          }
        }
        const yOpt = yOf((eq - 1) * 100);
        return (
          <g>
            <line
              x1={xOf(bestLev)}
              y1={pT}
              x2={xOf(bestLev)}
              y2={H - pB}
              stroke="#00c087"
              strokeDasharray="3 3"
              strokeWidth="1.2"
            />
            <circle cx={xOf(bestLev)} cy={yOpt} r="3.5" fill="#00c087" stroke="#08080b" strokeWidth="1.5" />
          </g>
        );
      })()}
      <text x={pL} y={H - 6} fill="#71717a" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
        1x
      </text>
      {bestLev > maxX && (
        <text x={W / 2} y={H - 6} textAnchor="middle" fill="#a1a1aa" fontSize="9" fontFamily="Noto Sans KR, sans-serif">
          1x~{maxX}x 구간 표시 (최적 {bestLev.toFixed(1)}x)
        </text>
      )}
      <text x={W - pR} y={H - 6} textAnchor="end" fill="#71717a" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
        {maxX}x
      </text>
    </svg>
  );
}

export function ReportTabs({
  trades,
  reviews,
  games,
  feeRate,
  tz,
  gameBest,
  onJumpRealTrade,
  onDeleteRealTrade,
  onUpdateRealMemo,
  onClearRealTrades,
  onExportTradesCSV,
  onJumpPractice,
  onDeletePractice,
  onClearGames,
}: ReportTabsProps) {
  const [tab, setTab] = useState<ReportTab>("trades");
  const [query, setQuery] = useState("");
  const [tradeFilter, setTradeFilter] = useState<"all" | "win" | "loss">("all");
  const [confirmClearTrades, setConfirmClearTrades] = useState(false);
  const [confirmClearGames, setConfirmClearGames] = useState(false);
  const [levSource, setLevSource] = useState<LevSource>("real");
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>("all");

  const filteredTrades = useMemo(() => {
    const q = query.trim().toLowerCase();
    return trades
      .map((t, idx) => ({ t, idx }))
      .filter(({ t }) => {
        if (tradeFilter === "win" && t.pct < 0) return false;
        if (tradeFilter === "loss" && t.pct >= 0) return false;
        if (!q) return true;
        return (
          (t.symbol || "").toLowerCase().includes(q) ||
          (t.memo || "").toLowerCase().includes(q) ||
          (t.date || "").toLowerCase().includes(q) ||
          t.side.toLowerCase().includes(q)
        );
      });
  }, [trades, query, tradeFilter]);

  const activeLevList = levSource === "real" ? trades : levSource === "review" ? reviews : games;
  const levAnalysis = useMemo(
    () => analyzeLevData(activeLevList, feeRate, levSource === "real"),
    [activeLevList, feeRate, levSource],
  );

  const realStats = useMemo(() => calcSummaryStats(trades), [trades]);
  const filteredReviews = useMemo(() => {
    return reviews
      .map((r, idx) => ({ r, idx }))
      .filter(({ r }) => {
        if (reviewFilter === "target") return r.targetIdx != null;
        if (reviewFilter === "free") return r.targetIdx == null;
        return true;
      });
  }, [reviews, reviewFilter]);
  const rvStats = useMemo(() => calcSummaryStats(filteredReviews.map((x) => x.r)), [filteredReviews]);
  const rvAnalysis = useMemo(
    () => analyzeLevData(filteredReviews.map((x) => x.r), feeRate, false),
    [filteredReviews, feeRate],
  );
  const gmStats = useMemo(() => calcSummaryStats(games), [games]);
  const gmAnalysis = useMemo(() => analyzeLevData(games, feeRate, false), [games, feeRate]);

  const tabs: Array<{ id: ReportTab; label: string; count?: number }> = [
    { id: "trades", label: "내 매매 내역", count: trades.length },
    { id: "lev", label: "레버리지 · 시드 분석" },
    { id: "review", label: "복기 시험 리포트", count: reviews.length },
    { id: "game", label: "차트 게임 전광판", count: games.length },
  ];

  const verdictStyle: Record<string, string> = {
    PERFECT: "text-emerald-300 border-emerald-500/40 bg-emerald-500/12",
    PASS: "text-sky-300 border-sky-500/40 bg-sky-500/12",
    DIR_ONLY: "text-amber-300 border-amber-500/40 bg-amber-500/12",
    ALT_WIN: "text-purple-300 border-purple-500/40 bg-purple-500/12",
    WRONG: "text-rose-300 border-rose-500/40 bg-rose-500/12",
    FREE: "text-zinc-300 border-zinc-600 bg-zinc-800/70",
  };

  return (
    <section className="px-3 pb-6 pt-2 border-t border-[#1c1c22] bg-[#07070a]">
      <div className="bg-[#0e0e13] border border-[#1f1f27] rounded-lg overflow-hidden">
        {/* Tab bar */}
        <div
          className="flex flex-wrap items-center gap-1 px-2.5 py-2 border-b border-[#1c1c24] bg-[#0b0b0f]"
          role="tablist"
          aria-label="리포트 탭"
        >
          {tabs.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`px-3 h-8 rounded text-[12px] font-medium transition-colors whitespace-nowrap ${
                  active
                    ? "bg-[#f5b82e]/15 text-[#f5b82e] border border-[#f5b82e]/45"
                    : "text-zinc-400 border border-transparent hover:bg-[#17171f] hover:text-zinc-100"
                }`}
              >
                {item.label}
                {item.count != null && (
                  <span className="ml-1.5 text-[10.5px] font-mono-num opacity-80">{item.count}</span>
                )}
              </button>
            );
          })}
        </div>

        {/* Tab 1: Real Trades Table */}
        {tab === "trades" && (
          <div className="p-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="종목, 날짜, 메모 검색..."
                    className="pl-8 pr-3 h-8 w-52 rounded border border-[#262632] bg-[#121218] text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[#f5b82e]/60"
                  />
                </div>
                <div className="flex items-center gap-1">
                  {(
                    [
                      ["all", "전체"],
                      ["win", "수익"],
                      ["loss", "손실"],
                    ] as const
                  ).map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setTradeFilter(k)}
                      className={`px-2.5 h-8 rounded border text-[11px] font-medium ${
                        tradeFilter === k
                          ? "border-zinc-500 bg-zinc-800 text-zinc-100"
                          : "border-[#23232e] bg-[#121218] text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onExportTradesCSV}
                  disabled={!trades.length}
                  className="inline-flex items-center gap-1 px-2.5 h-8 rounded border border-[#2a2a36] bg-[#14141b] hover:bg-[#1e1e28] text-[11px] text-zinc-200 disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5" />
                  CSV 저장
                </button>
                <button
                  type="button"
                  disabled={!trades.length}
                  onClick={() => {
                    if (!confirmClearTrades) {
                      setConfirmClearTrades(true);
                      setTimeout(() => setConfirmClearTrades(false), 3000);
                    } else {
                      setConfirmClearTrades(false);
                      onClearRealTrades();
                    }
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 h-8 rounded border text-[11px] disabled:opacity-40 ${
                    confirmClearTrades
                      ? "border-rose-500 bg-rose-500/20 text-rose-200"
                      : "border-[#2a2a36] bg-[#14141b] text-zinc-400 hover:text-rose-300"
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {confirmClearTrades ? "한 번 더 삭제" : "전체 삭제"}
                </button>
              </div>
            </div>

            {filteredTrades.length === 0 ? (
              <div className="py-10 text-center text-xs text-zinc-500">
                {trades.length === 0
                  ? "저장된 매매 내역이 없습니다. 상단 '내역 붙여넣기' 또는 '+ 1건 추가'로 등록해 보세요."
                  : "검색 조건에 맞는 매매가 없습니다."}
              </div>
            ) : (
              <div className="overflow-x-auto scroll-thin">
                <table className="w-full text-left border-collapse min-w-[760px]">
                  <thead>
                    <tr className="border-b border-[#22222b] text-[11px] text-zinc-400">
                      <th className="py-2 px-2 font-medium">#</th>
                      <th className="py-2 px-2 font-medium">일시</th>
                      <th className="py-2 px-2 font-medium">종목</th>
                      <th className="py-2 px-2 font-medium">방향</th>
                      <th className="py-2 px-2 font-medium text-right">배율</th>
                      <th className="py-2 px-2 font-medium text-right">진입가</th>
                      <th className="py-2 px-2 font-medium text-right">청산가</th>
                      <th className="py-2 px-2 font-medium text-right">수익률</th>
                      <th className="py-2 px-2 font-medium">복기 메모 (직접 수정)</th>
                      <th className="py-2 px-2 font-medium text-center">관리</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1a1a22] text-[12px]">
                    {filteredTrades.map(({ t, idx }) => (
                      <tr
                        key={`${t.openTime}_${idx}`}
                        onClick={() => onJumpRealTrade(idx)}
                        className="hover:bg-[#15151d] cursor-pointer transition-colors"
                      >
                        <td className="py-2 px-2 font-mono-num text-zinc-500">{idx + 1}</td>
                        <td className="py-2 px-2 font-mono-num text-zinc-300 whitespace-nowrap">
                          {t.openTime || t.date}
                        </td>
                        <td className="py-2 px-2 font-mono-num font-semibold text-zinc-100">{t.symbol}</td>
                        <td className="py-2 px-2">
                          <span
                            className={`text-[10.5px] font-semibold px-1.5 py-0.5 rounded ${
                              t.side === "LONG"
                                ? "bg-emerald-500/15 text-emerald-300"
                                : "bg-rose-500/15 text-rose-300"
                            }`}
                          >
                            {t.side}
                          </span>
                        </td>
                        <td className="py-2 px-2 text-right font-mono-num text-zinc-300">{resolveEffectiveLev(t, feeRate)}x</td>
                        <td className="py-2 px-2 text-right font-mono-num text-zinc-200">{fPr(t.entry)}</td>
                        <td className="py-2 px-2 text-right font-mono-num text-zinc-200">{fPr(t.exit)}</td>
                        <td className={`py-2 px-2 text-right font-mono-num font-semibold ${pnlClass(t.pct)}`}>
                          {fP(t.pct)}
                        </td>
                        <td
                          className="py-1.5 px-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="text"
                            value={t.memo || ""}
                            onChange={(e) => onUpdateRealMemo(idx, e.target.value)}
                            placeholder="메모 입력..."
                            className="w-full min-w-[160px] px-2 h-7 rounded border border-transparent hover:border-[#2a2a36] focus:border-[#f5b82e]/50 bg-transparent focus:bg-[#101016] text-xs text-zinc-200 focus:outline-none"
                          />
                        </td>
                        <td
                          className="py-2 px-2 text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            aria-label={`${idx + 1}번 매매 삭제`}
                            onClick={() => onDeleteRealTrade(idx)}
                            className="p-1 rounded text-zinc-500 hover:text-rose-400 hover:bg-rose-500/15"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Leverage & Seed Analysis */}
        {tab === "lev" && (
          <div className="p-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {(
                  [
                    ["real", `실제 매매 (${trades.length})`],
                    ["review", `복기 연습 (${reviews.length})`],
                    ["game", `랜덤 게임 (${games.length})`],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setLevSource(k)}
                    className={`px-3 h-8 rounded border text-[11.5px] font-medium ${
                      levSource === k
                        ? "border-[#f5b82e]/55 bg-[#f5b82e]/15 text-[#f5b82e]"
                        : "border-[#24242f] bg-[#121218] text-zinc-400 hover:text-zinc-100"
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <div className="text-[11px] font-mono-num text-zinc-400">
                편도 수수료 기준: {feeRate.toFixed(2)}%
              </div>
            </div>

            {activeLevList.length === 0 ? (
              <div className="py-10 text-center text-xs text-zinc-500">
                선택한 출처에 분석할 매매 기록이 없습니다.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                  <div className="bg-[#121218] border border-[#22222c] rounded-lg p-3 space-y-2">
                    <div className="text-[11px] text-zinc-400">최적 복리 레버리지 (Kelly 탐색)</div>
                    <div className="text-2xl font-bold font-mono-num text-[#f5b82e]">
                      {levAnalysis.bL.toFixed(1)}x
                    </div>
                    <div className={`text-xs font-mono-num ${pnlClass(levAnalysis.bP)}`}>
                      기대 누적 수익률 {fP(levAnalysis.bP)}
                    </div>
                    <div className="pt-2 border-t border-[#1e1e28] text-[11px] text-zinc-300 space-y-1 font-mono-num">
                      <div>보수적 절반 배율(Half): {levAnalysis.hL.toFixed(1)}x ({fP(levAnalysis.hP)})</div>
                      <div>단일 최대 1x 손실: {fP(levAnalysis.mR * 100)}</div>
                      <div>청산 임계 배율: {isFinite(levAnalysis.lLim) ? `${levAnalysis.lLim.toFixed(1)}x` : "제한없음"}</div>
                    </div>
                  </div>
                  <div className="lg:col-span-2 bg-[#121218] border border-[#22222c] rounded-lg p-3">
                    <div className="text-[11px] text-zinc-400 mb-1.5">배율별 복리 수익률 곡선</div>
                    <LeverageCurveSVG
                      bR={levAnalysis.bR}
                      bestLev={levAnalysis.bL}
                      lLim={levAnalysis.lLim}
                    />
                  </div>
                </div>

                {/* Seed comparison cards */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {SEEDS.map((sd) => {
                    const finalOpt = sd * levAnalysis.bE;
                    const finalActual = sd * levAnalysis.aE;
                    return (
                      <div key={sd} className="bg-[#121218] border border-[#22222c] rounded-md p-2.5 font-mono-num">
                        <div className="text-[11px] text-zinc-400 mb-1">시드 {fSeed(sd)}</div>
                        <div className="text-[12.5px] font-bold text-[#f5b82e]">{fM(finalOpt)}</div>
                        <div className="text-[10px] text-zinc-400 mt-0.5">실제배율: {fM(finalActual)}</div>
                      </div>
                    );
                  })}
                </div>

                {/* Per-trade table */}
                <div className="overflow-x-auto scroll-thin">
                  <table className="w-full text-left border-collapse min-w-[700px]">
                    <thead>
                      <tr className="border-b border-[#22222b] text-[11px] text-zinc-400">
                        <th className="py-2 px-2">#</th>
                        <th className="py-2 px-2">날짜</th>
                        <th className="py-2 px-2 text-right">1x 순수익</th>
                        <th className="py-2 px-2 text-right">실제 누적</th>
                        {LEVS.map((lv) => (
                          <th key={lv} className="py-2 px-2 text-right">{lv}x 누적</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1a1a22] text-[11.5px] font-mono-num">
                      {levAnalysis.rows.map((r) => (
                        <tr key={r.i} className="hover:bg-[#15151d]">
                          <td className="py-1.5 px-2 text-zinc-500">{r.i + 1}</td>
                          <td className="py-1.5 px-2 text-zinc-300">{r.dt}</td>
                          <td className={`py-1.5 px-2 text-right ${pnlClass(r.bp)}`}>{fP(r.bp)}</td>
                          <td className={`py-1.5 px-2 text-right ${r.al ? "text-rose-400" : pnlClass(r.ap)}`}>
                            {r.al ? "청산" : fP(r.ap)}
                          </td>
                          {LEVS.map((lv) => (
                            <td
                              key={lv}
                              className={`py-1.5 px-2 text-right ${r.res[lv].l ? "text-rose-400" : pnlClass(r.res[lv].p)}`}
                            >
                              {r.res[lv].l ? "청산" : fP(r.res[lv].p)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

        {/* Tab 3: Review Exam Report */}
        {tab === "review" && (
          <div className="p-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {(
                  [
                    ["all", "전체"],
                    ["target", "실제 매매 대상"],
                    ["free", "자유 구간"],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setReviewFilter(k)}
                    className={`px-3 h-8 rounded border text-[11.5px] font-medium ${
                      reviewFilter === k
                        ? "border-sky-500/55 bg-sky-500/15 text-sky-300"
                        : "border-[#24242f] bg-[#121218] text-zinc-400 hover:text-zinc-100"
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <div className="text-[11px] font-mono-num text-zinc-400">
                필터 결과 {filteredReviews.length}건
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="bg-[#121218] border border-amber-500/25 rounded-lg p-3 font-mono-num">
                <div className="text-[11px] text-amber-300 font-semibold mb-1.5">실제 매매 성적 요약</div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <div className="text-zinc-500 text-[10.5px]">건수</div>
                    <div className="text-zinc-100 font-bold">{realStats.n}건</div>
                  </div>
                  <div>
                    <div className="text-zinc-500 text-[10.5px]">승률</div>
                    <div className="text-zinc-100 font-bold">{realStats.wr.toFixed(1)}%</div>
                  </div>
                  <div>
                    <div className="text-zinc-500 text-[10.5px]">누적 수익</div>
                    <div className={`font-bold ${pnlClass(realStats.cum)}`}>{fP(realStats.cum)}</div>
                  </div>
                </div>
              </div>
              <div className="bg-[#121218] border border-sky-500/25 rounded-lg p-3 font-mono-num">
                <div className="text-[11px] text-sky-300 font-semibold mb-1.5">복기 연습 성적 요약</div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <div className="text-zinc-500 text-[10.5px]">건수</div>
                    <div className="text-zinc-100 font-bold">{rvStats.n}건</div>
                  </div>
                  <div>
                    <div className="text-zinc-500 text-[10.5px]">승률</div>
                    <div className="text-zinc-100 font-bold">{rvStats.wr.toFixed(1)}%</div>
                  </div>
                  <div>
                    <div className="text-zinc-500 text-[10.5px]">누적 수익</div>
                    <div className={`font-bold ${pnlClass(rvStats.cum)}`}>{fP(rvStats.cum)}</div>
                  </div>
                </div>
              </div>
            </div>

            <DualLineChart
              title="실제 매매 vs 복기 누적 수익률 (%)"
              unit="%"
              realSeries={trades.reduce<number[]>((acc, t) => {
                const prev = acc[acc.length - 1];
                acc.push((Math.max(0, (1 + prev / 100) * (1 + t.pct / 100)) - 1) * 100);
                return acc;
              }, [0])}
              compSeries={filteredReviews.reduce<number[]>((acc, { r }) => {
                const prev = acc[acc.length - 1];
                acc.push((Math.max(0, (1 + prev / 100) * (1 + r.pct / 100)) - 1) * 100);
                return acc;
              }, [0])}
              compLabel="복기 연습"
              compColor="#38bdf8"
              isPct
              refLine={0}
            />

            {filteredReviews.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {SEEDS.map((sd) => (
                  <div key={sd} className="bg-[#121218] border border-[#22222c] rounded-md p-2.5 font-mono-num">
                    <div className="text-[11px] text-zinc-400">시드 {fSeed(sd)}</div>
                    <div className={`text-[12.5px] font-bold mt-0.5 ${pnlClass(rvStats.cum)}`}>
                      {fM(sd * rvAnalysis.aE)}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {filteredReviews.length === 0 ? (
              <div className="py-8 text-center text-xs text-zinc-500">
                아직 저장된 복기 연습 기록이 없습니다. 차트에서 W키를 눌러 복기 연습을 시작해 보세요.
              </div>
            ) : (
              <div className="overflow-x-auto scroll-thin">
                <table className="w-full text-left border-collapse min-w-[740px]">
                  <thead>
                    <tr className="border-b border-[#22222b] text-[11px] text-zinc-400">
                      <th className="py-2 px-2">일시</th>
                      <th className="py-2 px-2">종목/TF</th>
                      <th className="py-2 px-2">내 포지션</th>
                      <th className="py-2 px-2 text-right">내 수익률</th>
                      <th className="py-2 px-2 text-right">실제 수익률</th>
                      <th className="py-2 px-2">판정</th>
                      <th className="py-2 px-2">청산 사유</th>
                      <th className="py-2 px-2 text-center">삭제</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1a1a22] text-[11.5px] font-mono-num">
                    {filteredReviews.map(({ r, idx }) => (
                      <tr
                        key={r.id || idx}
                        onClick={() => onJumpPractice("review", idx)}
                        className="hover:bg-[#15151d] cursor-pointer"
                      >
                        <td className="py-2 px-2 text-zinc-300 whitespace-nowrap">
                          {fmtFullTime(r.openTime, tz, false)}
                        </td>
                        <td className="py-2 px-2 text-zinc-100">
                          {r.symbol} <span className="text-zinc-500">{r.tf}</span>
                        </td>
                        <td className="py-2 px-2">
                          <span className={r.side === "LONG" ? "text-emerald-300" : "text-rose-300"}>
                            {r.side} {r.usedLev}x
                          </span>
                        </td>
                        <td className={`py-2 px-2 text-right font-semibold ${pnlClass(r.pct)}`}>
                          {fP(r.pct)}
                        </td>
                        <td className={`py-2 px-2 text-right ${r.origPct != null ? pnlClass(r.origPct) : "text-zinc-500"}`}>
                          {r.origPct != null ? fP(r.origPct) : "-"}
                        </td>
                        <td className="py-2 px-2">
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded border text-[10px] font-sans ${
                              verdictStyle[r.verdictCode || "FREE"] || verdictStyle.FREE
                            }`}
                          >
                            {r.verdict || "자유연습"}
                          </span>
                        </td>
                        <td className="py-2 px-2 text-zinc-400 font-sans">{r.reason}</td>
                        <td
                          className="py-2 px-2 text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            aria-label="복기 기록 삭제"
                            onClick={() => onDeletePractice("review", idx)}
                            className="p-1 rounded text-zinc-500 hover:text-rose-400 hover:bg-rose-500/15"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 4: Random Chart Game Hall of Fame */}
        {tab === "game" && (
          <div className="p-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-emerald-300">
                <Trophy className="w-4 h-4" />
                랜덤 차트 게임 명예의 전당
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (!confirmClearGames) {
                      setConfirmClearGames(true);
                      setTimeout(() => setConfirmClearGames(false), 3000);
                    } else {
                      setConfirmClearGames(false);
                      onClearGames(true);
                    }
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 h-7 rounded border text-[11px] ${
                    confirmClearGames
                      ? "border-rose-500 bg-rose-500/20 text-rose-200"
                      : "border-[#2a2a36] bg-[#14141b] text-zinc-400 hover:text-rose-300"
                  }`}
                >
                  <RotateCcw className="w-3 h-3" />
                  {confirmClearGames ? "한 번 더 눌러 전체 초기화" : "기록·명예의 전당 초기화"}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 font-mono-num">
              <div className="bg-[#121218] border border-amber-500/30 rounded-lg p-3">
                <div className="text-[11px] text-zinc-400 font-sans">역대 최고 시드</div>
                <div className="text-lg font-bold text-amber-300 mt-1">{fM(gameBest.bestSeed)}</div>
                <div className="text-[10.5px] text-zinc-500 mt-0.5">
                  최고 수익률 {fP((gameBest.bestSeed / FIXED_SEED - 1) * 100)}
                </div>
              </div>
              <div className="bg-[#121218] border border-sky-500/30 rounded-lg p-3">
                <div className="text-[11px] text-zinc-400 font-sans">역대 최고 승률</div>
                <div className="text-lg font-bold text-sky-300 mt-1">
                  {gameBest.bestWinRate.toFixed(1)}%
                </div>
                <div className="text-[10.5px] text-zinc-500 mt-0.5">
                  달성 시점 {gameBest.bestWinRateGames}판
                </div>
              </div>
              <div className="bg-[#121218] border border-emerald-500/30 rounded-lg p-3">
                <div className="text-[11px] text-zinc-400 font-sans">최장 생존 / 연승</div>
                <div className="text-lg font-bold text-emerald-300 mt-1">
                  {gameBest.bestSurvival}판 / {gameBest.bestStreak}연승
                </div>
                <div className="text-[10.5px] text-zinc-500 mt-0.5">
                  최고 연승 수익 {fP(gameBest.bestStreakPct)}
                </div>
              </div>
              <div className="bg-[#121218] border border-[#262632] rounded-lg p-3">
                <div className="text-[11px] text-zinc-400 font-sans">전체 누적</div>
                <div className="text-lg font-bold text-zinc-100 mt-1">
                  {gmStats.n}판 ({gmStats.wr.toFixed(1)}%)
                </div>
                <div className={`text-[10.5px] mt-0.5 ${pnlClass(gmStats.cum)}`}>
                  누적 {fP(gmStats.cum)} · 청산 {gmStats.liqs}회
                </div>
              </div>
            </div>

            {games.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {SEEDS.map((sd) => (
                  <div key={sd} className="bg-[#121218] border border-[#22222c] rounded-md p-2.5 font-mono-num">
                    <div className="text-[11px] text-zinc-400">시드 {fSeed(sd)}</div>
                    <div className="text-[12.5px] font-bold text-emerald-300 mt-0.5">
                      {fM(sd * gmAnalysis.bE)}
                    </div>
                    <div className="text-[10px] text-zinc-500">최적 {gmAnalysis.bL.toFixed(1)}x</div>
                  </div>
                ))}
              </div>
            )}

            {games.length === 0 ? (
              <div className="py-8 text-center text-xs text-zinc-500">
                아직 랜덤 차트 게임 기록이 없습니다. Q키 또는 우측 '랜덤게임(Q)' 버튼으로 도전해 보세요.
              </div>
            ) : (
              <div className="overflow-x-auto scroll-thin">
                <table className="w-full text-left border-collapse min-w-[700px]">
                  <thead>
                    <tr className="border-b border-[#22222b] text-[11px] text-zinc-400">
                      <th className="py-2 px-2">일시</th>
                      <th className="py-2 px-2">종목/TF</th>
                      <th className="py-2 px-2">포지션</th>
                      <th className="py-2 px-2 text-right">수익률</th>
                      <th className="py-2 px-2 text-right">종료 시드</th>
                      <th className="py-2 px-2">청산 사유</th>
                      <th className="py-2 px-2 text-center">삭제</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1a1a22] text-[11.5px] font-mono-num">
                    {games.map((g, idx) => (
                      <tr
                        key={g.id || idx}
                        onClick={() => onJumpPractice("game", idx)}
                        className="hover:bg-[#15151d] cursor-pointer"
                      >
                        <td className="py-2 px-2 text-zinc-300 whitespace-nowrap">
                          {fmtFullTime(g.openTime, tz, false)}
                        </td>
                        <td className="py-2 px-2 text-zinc-100">
                          {g.symbol} <span className="text-zinc-500">{g.tf}</span>
                        </td>
                        <td className="py-2 px-2">
                          <span className={g.side === "LONG" ? "text-emerald-300" : "text-rose-300"}>
                            {g.side} {g.usedLev}x
                          </span>
                        </td>
                        <td className={`py-2 px-2 text-right font-semibold ${pnlClass(g.pct)}`}>
                          {fP(g.pct)}
                        </td>
                        <td className="py-2 px-2 text-right text-zinc-200">
                          {g.endBal != null ? fM(g.endBal) : "-"}
                        </td>
                        <td className="py-2 px-2 text-zinc-400 font-sans">{g.reason}</td>
                        <td
                          className="py-2 px-2 text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            aria-label="게임 기록 삭제"
                            onClick={() => onDeletePractice("game", idx)}
                            className="p-1 rounded text-zinc-500 hover:text-rose-400 hover:bg-rose-500/15"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
