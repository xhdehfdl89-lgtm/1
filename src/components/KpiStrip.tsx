import React from "react";
import type { ListMode, PracticeRecord, TimezoneMode, Trade } from "../engine/types";
import {
  FIXED_SEED,
  LEVS,
  analyzeLevData,
  calcListElapsed,
  calcSummaryStats,
  fM,
  fP,
  fmtElapsedLong,
  pnlClass,
} from "../engine/pure";

interface KpiStripProps {
  listMode: ListMode;
  activeList: Array<Trade | PracticeRecord>;
  activeLabelPrefix?: string;
  feeRate: number;
  liqPct: number;
  practiceLev: number;
  tz: TimezoneMode;
  tf: "1m" | "5m" | "15m" | "1h" | "4h" | "1d" | "1w";
}

export const KpiStrip: React.FC<KpiStripProps> = ({
  listMode,
  activeList,
  activeLabelPrefix = "",
  feeRate,
  liqPct,
  practiceLev,
  tz,
  tf,
}) => {
  const curLev = listMode === "game" ? practiceLev : listMode === "review" ? 10 : 0;
  const showLevs = listMode === "review" ? [3, 5, 10, 20, 30] : listMode === "game" ? [20, 30, 50] : [...LEVS];
  const anOpts =
    listMode === "game"
      ? { floorRatio: 1 - liqPct / 100, useEndBal: true, baseSeed: FIXED_SEED }
      : { floorRatio: 0, useEndBal: false, baseSeed: FIXED_SEED };
  const an = analyzeLevData(activeList, feeRate, listMode === "real", anOpts);
  const srcS = calcSummaryStats(activeList);
  const elapsed = calcListElapsed(activeList, tf, tz);
  const aP = (an.aE - 1) * 100;

  const modeMeta =
    listMode === "real"
      ? { title: "1 실제 매매", border: "border-amber-500/50", text: "text-amber-300" }
      : listMode === "review"
        ? { title: "2 복기 연습", border: "border-sky-500/50", text: "text-sky-300" }
        : { title: "3 랜덤 연습", border: "border-emerald-500/50", text: "text-emerald-300" };

  return (
    <div
      className="grid gap-1.5"
      style={{ gridTemplateColumns: "repeat(auto-fit, minmax(128px, 1fr))" }}
      aria-label="핵심 수익 지표"
    >
      <div className={`rounded-lg border ${modeMeta.border} bg-[var(--s1)] px-2.5 py-2`}>
        <div className={`text-[11px] font-semibold truncate ${modeMeta.text}`}>
          {modeMeta.title} · {activeLabelPrefix}
          {srcS.n}건
        </div>
        <div className={`font-mono-num text-sm font-bold leading-snug ${pnlClass(aP)}`}>
          {srcS.n ? `${fP(aP)}${an.aL ? " (청산)" : ""}` : "-"}
        </div>
        <div className="text-[11px] text-zinc-400 tabular-nums truncate">
          {srcS.n
            ? `승률 ${srcS.wr.toFixed(0)}% · ${fM(FIXED_SEED * an.aE)}${elapsed.bars ? ` · ${fmtElapsedLong(elapsed.ms)}` : ""}`
            : "시드 100,000원"}
        </div>
      </div>

      {showLevs.map((L) => {
        const isCur = listMode !== "real" && L === curLev;
        const cp = (an.eq[L] - 1) * 100;
        const lbl =
          L === 1
            ? "현물 (1x)"
            : listMode === "review"
              ? L === 10
                ? "10x (연습)"
                : `${L}x 시뮬`
              : `${L}x 시뮬`;
        return (
          <div
            key={L}
            className={`rounded-lg border px-2.5 py-2 ${
              isCur ? "border-amber-500/60 bg-amber-950/15" : "border-[var(--bd)] bg-[var(--s1)]"
            }`}
          >
            <div className={`text-[11px] truncate ${isCur ? "font-bold text-amber-300" : "text-zinc-400"}`}>
              {lbl}
              {isCur ? " · 현재" : ""}
            </div>
            <div className={`font-mono-num text-sm font-bold leading-snug ${pnlClass(cp)}`}>
              {srcS.n ? `${fP(cp)}${an.lq[L] ? " (청산)" : ""}` : "-"}
            </div>
            <div className="text-[11px] text-zinc-400 tabular-nums truncate">
              {srcS.n ? fM(FIXED_SEED * an.eq[L]) : "100,000원"}
            </div>
          </div>
        );
      })}

      <div className="rounded-lg border border-purple-500/50 bg-[var(--s1)] px-2.5 py-2">
        <div className="text-[11px] font-semibold text-purple-300 truncate">최적 복리 배율</div>
        <div className="font-mono-num text-sm font-bold leading-snug text-purple-200">
          {an.bR.length ? (an.bL === 0 ? "0x (금지)" : `${an.bL}x`) : "-"}
        </div>
        <div className="text-[11px] text-zinc-400 tabular-nums truncate">
          {an.bR.length ? `${fP(an.bP)}${an.hL > 0 ? ` · 안전 ${an.hL}x` : ""}` : "데이터 없음"}
        </div>
      </div>
    </div>
  );
};
