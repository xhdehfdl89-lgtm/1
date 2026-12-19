import { useState } from "react";
import { Maximize2, Play, RotateCcw, Star } from "lucide-react";
import type { ChallengeRecord, ListMode, PracticeRecord, Trade } from "../engine/types";
import {
  CHAL_LEVS,
  CHAL_LIQS,
  CHAL_MIN_TRADES,
  FIXED_SEED,
  REVIEW_FIXED_LEV,
  analyzeLevData,
  buildSeries,
  calcSummaryStats,
  chalKey,
  fM,
  fP,
  fmtElapsedLong,
  pnlClass,
  recordTierLabel,
} from "../engine/pure";

interface DualLineChartProps {
  title: string;
  unit: string;
  realSeries: number[];
  compSeries: number[];
  compLabel: string;
  compColor: string;
  isPct?: boolean;
  refLine?: number;
}

export function DualLineChart({
  title,
  unit,
  realSeries,
  compSeries,
  compLabel,
  compColor,
  isPct = true,
  refLine,
}: DualLineChartProps) {
  const W = 540;
  const H = 180;
  const pL = 50;
  const pR = 14;
  const pT = 16;
  const pB = 24;
  const iW = W - pL - pR;
  const iH = H - pT - pB;

  const allVals = [...realSeries, ...compSeries, ...(refLine != null ? [refLine] : [])].filter((v) =>
    isFinite(v),
  );
  if (allVals.length === 0) allVals.push(0);

  let mn = Math.min(...allVals);
  let mx = Math.max(...allVals);
  if (!isPct) {
    mn = Math.min(0, mn);
    mx = Math.max(100, mx);
  }
  const sp = Math.max(isPct ? 10 : 20, mx - mn);
  mn -= isPct ? sp * 0.1 : 0;
  mx += isPct ? sp * 0.1 : 0;
  const rng = Math.max(1e-6, mx - mn);

  const maxLen = Math.max(2, realSeries.length, compSeries.length);
  const xOf = (idx: number, total: number) =>
    pL + (total <= 1 ? iW / 2 : (idx / Math.max(1, maxLen - 1)) * iW);
  const yOf = (v: number) => pT + (1 - (v - mn) / rng) * iH;

  const toPath = (arr: number[]) =>
    arr
      .map((v, i) => `${i === 0 ? "M" : "L"}${xOf(i, arr.length).toFixed(1)},${yOf(v).toFixed(1)}`)
      .join(" ");

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((r) => mn + rng * (1 - r));
  const minItems = isPct ? 2 : 1;
  const lastReal = realSeries.length >= minItems ? realSeries[realSeries.length - 1] : null;
  const lastComp = compSeries.length >= minItems ? compSeries[compSeries.length - 1] : null;

  return (
    <div className="bg-[#0e0e13] border border-[#1f1f27] rounded-lg p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div className="text-[12px] font-semibold text-zinc-200">{title}</div>
        <div className="flex items-center gap-3 text-[11px] font-mono-num">
          <span className="inline-flex items-center gap-1.5 text-amber-300">
            <span className="inline-block w-3 h-0.5 border-t border-dashed border-amber-400" />
            실제 {lastReal != null ? `${isPct ? fP(lastReal) : `${lastReal.toFixed(1)}%`}` : "-"}
          </span>
          <span className="inline-flex items-center gap-1.5" style={{ color: compColor }}>
            <span className="inline-block w-3 h-0.5" style={{ backgroundColor: compColor }} />
            {compLabel} {lastComp != null ? `${isPct ? fP(lastComp) : `${lastComp.toFixed(1)}%`}` : "-"}
          </span>
        </div>
      </div>

      {realSeries.length <= (isPct ? 1 : 0) && compSeries.length <= (isPct ? 1 : 0) ? (
        <div className="h-[156px] flex items-center justify-center text-xs text-zinc-500">
          아직 비교할 매매 기록이 없습니다. 내역을 붙여넣거나 연습 매매를 완료해 보세요.
        </div>
      ) : (
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block" role="img" aria-label={title}>
          {ticks.map((tv, i) => {
            const y = yOf(tv);
            return (
              <g key={i}>
                <line x1={pL} y1={y} x2={W - pR} y2={y} stroke="#1c1c25" strokeWidth="1" />
                <text
                  x={pL - 6}
                  y={y + 3.5}
                  textAnchor="end"
                  fill="#71717a"
                  fontSize="9.5"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {isPct ? `${tv >= 0 ? "+" : ""}${Math.round(tv)}${unit}` : `${Math.round(tv)}${unit}`}
                </text>
              </g>
            );
          })}
          {refLine != null && (
            <line
              x1={pL}
              y1={yOf(refLine)}
              x2={W - pR}
              y2={yOf(refLine)}
              stroke="#3f3f46"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
          )}
          {realSeries.length > 0 && (
            <path
              d={toPath(realSeries)}
              fill="none"
              stroke="#f5b82e"
              strokeWidth="1.8"
              strokeDasharray="4 3"
              opacity="0.9"
            />
          )}
          {compSeries.length > 0 && (
            <path d={toPath(compSeries)} fill="none" stroke={compColor} strokeWidth="2.1" />
          )}
          <text
            x={pL}
            y={H - 6}
            fill="#52525b"
            fontSize="9.5"
            fontFamily="JetBrains Mono, monospace"
          >
            시작
          </text>
          <text
            x={W - pR}
            y={H - 6}
            textAnchor="end"
            fill="#71717a"
            fontSize="9.5"
            fontFamily="JetBrains Mono, monospace"
          >
            최대 {Math.max(realSeries.length, compSeries.length) - (isPct ? 1 : 0)}건
          </text>
        </svg>
      )}
    </div>
  );
}

export interface ChallengeMatrixProps {
  chalRecords: Record<string, ChallengeRecord>;
  pinnedChalKey: string | null;
  activeLev: number;
  activeLiq: number;
  onSelectCondition: (lev: number, liq: number) => void;
  onStartFreshRun: (lev: number, liq: number) => void;
  onTogglePin: (key: string) => void;
  onResetRecords: () => void;
  compact?: boolean;
}

export function ChallengeMatrix({
  chalRecords,
  onStartFreshRun,
  onResetRecords,
}: ChallengeMatrixProps) {
  const [confirmReset, setConfirmReset] = useState(false);
  const key = chalKey(30, 30);
  const rec = chalRecords[key] || null;
  const tier = recordTierLabel(rec, rec && rec.bestRoi > 0 ? 1 : 0, 1);

  return (
    <div className="bg-[#0e0e13] border border-[#1f1f27] rounded-lg p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h3 className="text-[13px] font-semibold text-zinc-100">
            30x · 청산 -30% 챌린지 최고기록
          </h3>
          <p className="text-[11px] text-zinc-400 mt-0.5">
            시드 100,000원 · 30배 레버리지 · 청산 -30%(70,000원) · {CHAL_MIN_TRADES}판 완주 시 자동 등재
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onStartFreshRun(30, 30)}
            className="inline-flex items-center gap-1 px-3 h-7 rounded border border-emerald-500/45 bg-emerald-500/15 hover:bg-emerald-500/25 text-[11px] font-semibold text-emerald-200"
          >
            <Play className="w-3 h-3" />
            새 100판 도전
          </button>
          <button
            type="button"
            onClick={() => {
              if (!confirmReset) {
                setConfirmReset(true);
                setTimeout(() => setConfirmReset(false), 3000);
              } else {
                setConfirmReset(false);
                onResetRecords();
              }
            }}
            className={`inline-flex items-center gap-1 px-2.5 h-7 rounded border text-[11px] font-medium transition-colors ${
              confirmReset
                ? "border-rose-500 bg-rose-500/20 text-rose-200"
                : "border-[#2a2a36] bg-[#14141b] text-zinc-400 hover:text-zinc-100"
            }`}
          >
            <RotateCcw className="w-3 h-3" />
            {confirmReset ? "한 번 더 눌러 초기화" : "초기화"}
          </button>
        </div>
      </div>

      <div className={`rounded-lg border p-4 bg-[#121218] ${rec ? tier.tone : "border-[#22222c]"}`}>
        {rec ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono-num">
            <div>
              <div className="text-[11px] text-zinc-400 font-sans">최고 수익률</div>
              <div className={`text-xl font-bold mt-0.5 ${pnlClass(rec.bestRoi)}`}>{fP(rec.bestRoi)}</div>
            </div>
            <div>
              <div className="text-[11px] text-zinc-400 font-sans">승률 / 판수</div>
              <div className="text-xl font-bold text-zinc-100 mt-0.5">
                {rec.bestRoiWr.toFixed(1)}% <span className="text-xs text-zinc-400">({rec.bestRoiTrades}판)</span>
              </div>
            </div>
            <div>
              <div className="text-[11px] text-zinc-400 font-sans">최종 시드</div>
              <div className="text-xl font-bold text-amber-300 mt-0.5">{fM(rec.bestRoiSeed)}</div>
            </div>
            <div>
              <div className="text-[11px] text-zinc-400 font-sans">최고 연승 / 시간</div>
              <div className="text-lg font-bold text-sky-300 mt-0.5">
                {rec.bestStreak}연승 <span className="text-xs text-zinc-400">· {fmtElapsedLong(rec.bestRoiMs)}</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="py-3 text-center text-xs text-zinc-400">
            아직 등록된 <strong className="text-zinc-200">30x · 청산 -30%</strong> 공식 기록이 없습니다. 우측 <strong className="text-purple-300">랜덤게임 (Q)</strong>으로 100판 도전을 시작해 보세요.
          </div>
        )}
      </div>
    </div>
  );
}

export interface AnalyticsSectionProps {
  listMode: ListMode;
  trades: Trade[];
  reviews: PracticeRecord[];
  games: PracticeRecord[];
  feeRate: number;
  chalRecords: Record<string, ChallengeRecord>;
  pinnedChalKey: string | null;
  gameLev: number;
  liqPct: number;
  onSelectCondition: (lev: number, liq: number) => void;
  onStartFreshRun: (lev: number, liq: number) => void;
  onTogglePin: (key: string) => void;
  onResetRecords: () => void;
  onOpenFullscreenMatrix: () => void;
}

export function AnalyticsSection({
  listMode,
  trades,
  reviews,
  games,
  feeRate,
  chalRecords,
  pinnedChalKey,
  gameLev,
  liqPct,
  onSelectCondition,
  onStartFreshRun,
  onTogglePin,
  onResetRecords,
  onOpenFullscreenMatrix,
}: AnalyticsSectionProps) {
  const realSeries = buildSeries(trades);
  const compList = listMode === "review" ? reviews : games;
  const compSeries = buildSeries(compList);
  const compLabel = listMode === "review" ? "복기 연습" : "랜덤 게임";
  const compColor = listMode === "review" ? "#38bdf8" : "#00c087";

  const rvStats = calcSummaryStats(reviews);
  const rvSim = reviews.length ? analyzeLevData(reviews, feeRate, false) : null;
  const simLevs = [3, 5, 10, 20, 30];

  return (
    <section id="analyticsBoard" className="px-3 py-3 space-y-3 border-t border-[#1c1c22] bg-[#08080c]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-[13px] font-semibold text-zinc-100">실전 vs 연습 비교 분석</h2>
          <span className="text-[11px] text-zinc-400">
            실제 {trades.length}건 · 복기 {reviews.length}건 · 게임 {games.length}건
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenFullscreenMatrix}
          className="inline-flex items-center gap-1.5 px-2.5 h-7 rounded border border-[#2a2a36] bg-[#13131a] hover:bg-[#1c1c26] text-[11px] text-zinc-200"
        >
          <Maximize2 className="w-3.5 h-3.5" />
          최고기록 크게 보기
        </button>
      </div>

      {/* Dual comparison charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <DualLineChart
          title="누적 복리 수익률 비교 (%)"
          unit="%"
          realSeries={realSeries.ret}
          compSeries={compSeries.ret}
          compLabel={compLabel}
          compColor={compColor}
          isPct
          refLine={0}
        />
        <DualLineChart
          title="누적 승률 추이 비교 (%)"
          unit="%"
          realSeries={realSeries.wr}
          compSeries={compSeries.wr}
          compLabel={compLabel}
          compColor={compColor}
          isPct={false}
          refLine={50}
        />
      </div>

      {/* Restored Review 10x -> Multi-leverage Simulation */}
      {reviews.length > 0 && rvSim && (
        <div className="bg-[#0e0e13] border border-[#1f1f27] rounded-lg p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <div>
              <h3 className="text-[12px] font-semibold text-sky-300">
                복기 연습 배율별 시뮬레이션 (기본 {REVIEW_FIXED_LEV}x 고정 기록 환산)
              </h3>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                {reviews.length}판 · 승률 {rvStats.wr.toFixed(1)}% · 시드 {fM(FIXED_SEED)} 기준 복리 시뮬레이션
              </p>
            </div>
            <div className="text-[11px] font-mono-num text-amber-300">
              최적 복리 배율 {rvSim.bL.toFixed(1)}x ({fP(rvSim.bP)})
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {simLevs.map((lv) => {
              const eq = rvSim.eq[lv] ?? 1;
              const pct = (eq - 1) * 100;
              const liq = rvSim.lq[lv];
              return (
                <div
                  key={lv}
                  className={`rounded-md border p-2.5 font-mono-num ${
                    lv === REVIEW_FIXED_LEV
                      ? "border-sky-500/45 bg-sky-500/10"
                      : "border-[#22222c] bg-[#121218]"
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-1">
                    <span>{lv}x</span>
                    {lv === REVIEW_FIXED_LEV && <span className="text-[9.5px] text-sky-300">기준</span>}
                    {liq && <span className="text-[9.5px] text-rose-400">청산</span>}
                  </div>
                  <div className={`text-[13px] font-bold ${liq ? "text-rose-400" : pnlClass(pct)}`}>
                    {liq ? "-100.00%" : fP(pct)}
                  </div>
                  <div className="text-[10px] text-zinc-400 mt-0.5">{fM(FIXED_SEED * eq)}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 3x5 Challenge Matrix */}
      <ChallengeMatrix
        chalRecords={chalRecords}
        pinnedChalKey={pinnedChalKey}
        activeLev={gameLev}
        activeLiq={liqPct}
        onSelectCondition={onSelectCondition}
        onStartFreshRun={onStartFreshRun}
        onTogglePin={onTogglePin}
        onResetRecords={onResetRecords}
      />
    </section>
  );
}
