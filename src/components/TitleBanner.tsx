import React from "react";
import { Award } from "lucide-react";
import type { ChallengeRecord, GameBest, TimezoneMode } from "../engine/types";
import {
  CHAL_MIN_TRADES,
  FIXED_SEED,
  chalKey,
  fM,
  fP,
  fmtElapsedLong,
  pnlClass,
  recordTierLabel,
} from "../engine/pure";

interface TitleBannerProps {
  gameMode: boolean;
  gameBal: number;
  rpBal: number;
  liveEquityBal: number;
  rvSess: { trades: number; wins: number };
  hasPos: boolean;
  gameBest: GameBest;
  chalRecords: Record<string, ChallengeRecord>;
  pinnedChalKey: string | null;
  tz: TimezoneMode;
  flashing: boolean;
  onOpenChallengeBoard: () => void;
}

export const TitleBanner: React.FC<TitleBannerProps> = ({
  gameMode,
  gameBal,
  rpBal,
  liveEquityBal,
  rvSess,
  hasPos,
  gameBest,
  chalRecords,
  pinnedChalKey,
  flashing,
  onOpenChallengeBoard,
}) => {
  const showRec =
    chalRecords[chalKey(30, 30)] && (chalRecords[chalKey(30, 30)].bestRoiTrades || 0) >= CHAL_MIN_TRADES
      ? chalRecords[chalKey(30, 30)]
      : pinnedChalKey &&
          chalRecords[pinnedChalKey] &&
          (chalRecords[pinnedChalKey].bestRoiTrades || 0) >= CHAL_MIN_TRADES
        ? chalRecords[pinnedChalKey]
        : null;
  const tier = recordTierLabel(showRec, showRec && showRec.bestRoi > 0 ? 1 : 0, 1);

  const liqPct = 30;
  const sBal = gameMode ? liveEquityBal : hasPos ? liveEquityBal : rpBal;
  const sRoi = (sBal / FIXED_SEED - 1) * 100;
  const floorVal = FIXED_SEED * (1 - liqPct / 100);
  const busted = sBal <= floorVal;
  const trCnt = gameMode ? gameBest.curRunTrades || 0 : rvSess.trades || 0;
  const winCnt = gameMode ? gameBest.curRunWins || 0 : rvSess.wins || 0;
  const lossCnt = Math.max(0, trCnt - winCnt);
  const wrTxt = trCnt > 0 ? `${((winCnt / trCnt) * 100).toFixed(1)}%` : "-";
  const wrCol = trCnt > 0 ? (winCnt / trCnt >= 0.5 ? "text-sky-300" : "text-rose-300") : "text-zinc-200";

  const trades = gameBest.curRunTrades || 0;
  const pure = gameBest.runPure !== false;
  const setTarget = 20;
  const pctFill = Math.min(100, (trades / setTarget) * 100);
  const curRoi = (gameBal / FIXED_SEED - 1) * 100;

  return (
    <div
      className={`flex flex-wrap lg:flex-nowrap items-center justify-between gap-2.5 rounded-xl border bg-[var(--s1)] px-3 py-2 ${tier.tone} ${
        flashing ? "banner-flash" : ""
      }`}
    >
      {/* Left: current mode / 20-trade set progress */}
      <div className="flex flex-col gap-0.5 text-[11px] tabular-nums shrink-0 min-w-[130px]">
        {!gameMode ? (
          <>
            <span className="text-sky-300 font-bold whitespace-nowrap">복기연습 10x 고정</span>
            <span className="text-[10.5px] text-zinc-400 whitespace-nowrap">시드 100,000원</span>
          </>
        ) : trades > 0 && !pure ? (
          <>
            <span className="text-amber-300 font-bold whitespace-nowrap">혼합 조건 ({trades}/{setTarget})</span>
            <span className="text-[10.5px] text-zinc-400 whitespace-nowrap">R키 새 도전 시 공식 집계</span>
          </>
        ) : (
          <>
            <div className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="font-bold text-purple-300">30x · -30%</span>
              <span className="font-mono-num text-zinc-400">
                {trades}/{setTarget}매매
              </span>
            </div>
            <div className="h-1.5 w-24 overflow-hidden rounded-full bg-zinc-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-400 to-amber-400 transition-all duration-200"
                style={{ width: `${pctFill}%` }}
              />
            </div>
            <span className="text-[9.5px] text-zinc-500 whitespace-nowrap">
              5세트 = 100매매 1판 · {fP(curRoi)}
            </span>
          </>
        )}
      </div>

      {/* Center: Always-visible 4-card scoreboard */}
      <div
        className="grid flex-1 min-w-0 grid-cols-2 sm:grid-cols-4 gap-2 max-w-4xl"
        aria-label="실시간 전광판"
      >
        <div className="rounded-lg border border-amber-500/40 bg-[#14110c] px-2.5 py-1.5 tabular-nums">
          <div className="flex items-center justify-between text-[10px] font-semibold text-amber-300/90">
            <span>승 / 패</span>
            <span className="text-zinc-500">{gameMode ? "게임" : "복기"}</span>
          </div>
          <div className="font-mono-num text-base sm:text-lg font-extrabold leading-tight text-zinc-100 whitespace-nowrap">
            {winCnt}승 {lossCnt}패
          </div>
          <div className="text-[10px] text-zinc-400 whitespace-nowrap">
            총 {trCnt}전 · 최고 {gameBest.bestStreak || 0}연승
          </div>
        </div>

        <div className="rounded-lg border border-sky-500/35 bg-[#0e1118] px-2.5 py-1.5 tabular-nums">
          <div className="flex items-center justify-between text-[10px] font-semibold text-sky-300/90">
            <span>승률</span>
            <span className="text-zinc-500">{hasPos ? "진행중" : "누적"}</span>
          </div>
          <div className={`font-mono-num text-base sm:text-lg font-extrabold leading-tight whitespace-nowrap ${wrCol}`}>
            {wrTxt}
          </div>
          <div className="text-[10px] text-zinc-400 truncate">
            {gameMode
              ? `${fmtElapsedLong(gameBest.runElapsedMs || 0)} (${gameBest.runBars || 0}봉)`
              : "실시간 집계"}
          </div>
        </div>

        <div className="rounded-lg border border-zinc-700/70 bg-[#101016] px-2.5 py-1.5 tabular-nums">
          <div className="flex items-center justify-between text-[10px] font-semibold text-zinc-300">
            <span>현재 시드</span>
            <span className="text-zinc-500">시작 10만</span>
          </div>
          <div className={`font-mono-num text-base sm:text-lg font-extrabold leading-tight whitespace-nowrap ${pnlClass(sRoi)}`}>
            {fM(sBal)}
          </div>
          <div className="text-[10px] text-zinc-400 whitespace-nowrap">
            청산선 <span className="font-mono-num text-rose-300 font-semibold">{fM(floorVal)}</span>
          </div>
        </div>

        <div
          className={`rounded-lg border px-2.5 py-1.5 tabular-nums ${
            busted
              ? "border-rose-500/70 bg-rose-950/25"
              : sRoi > 0
                ? "border-emerald-500/40 bg-emerald-950/15"
                : sRoi < 0
                  ? "border-rose-500/40 bg-rose-950/15"
                  : "border-zinc-700/70 bg-[#101016]"
          }`}
        >
          <div className="flex items-center justify-between text-[10px] font-semibold text-zinc-300">
            <span>수익률</span>
            <span className={busted ? "text-rose-400 font-bold" : "text-zinc-500"}>
              {busted ? "청산(R)" : "-30%"}
            </span>
          </div>
          <div className={`font-mono-num text-base sm:text-lg font-extrabold leading-tight whitespace-nowrap ${pnlClass(sRoi)}`}>
            {fP(sRoi)}
          </div>
          <div className="text-[10px] text-zinc-400 whitespace-nowrap">
            {gameMode ? "30x 레버리지" : "복기 10x 기준"}
          </div>
        </div>
      </div>

      {/* Right: open challenge board button */}
      <button
        type="button"
        onClick={onOpenChallengeBoard}
        className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-amber-500/45 bg-amber-500/12 px-2.5 py-1.5 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-500/20"
      >
        <Award className="h-3.5 w-3.5" aria-hidden="true" />
        최고기록 {showRec ? fP(showRec.bestRoi) : "-"}
      </button>
    </div>
  );
};
