import React, { useMemo } from "react";
import { BarChart3, ChevronRight, FileText, RotateCcw, Shuffle } from "lucide-react";
import type { ListMode, PracticeRecord, TimezoneMode, Trade } from "../engine/types";
import {
  FIXED_SEED,
  analyzeLevData,
  fM,
  fP,
  pMs,
  pnlClass,
  tzParts,
} from "../engine/pure";

const DAILY_QUOTA = 100;

const POPULAR_SYMBOLS = [
  { sym: "BTCUSDT", label: "BTC", title: "비트코인 (BTCUSDT)", gold: false },
  { sym: "ETHUSDT", label: "ETH", title: "이더리움 (ETHUSDT)", gold: false },
  { sym: "SOLUSDT", label: "SOL", title: "솔라나 (SOLUSDT)", gold: false },
  { sym: "XRPUSDT", label: "XRP", title: "리플 (XRPUSDT)", gold: false },
  { sym: "DOGEUSDT", label: "DOGE", title: "도지코인 (DOGEUSDT)", gold: false },
  { sym: "PAXGUSDT", label: "금", title: "금 / Gold (PAXGUSDT)", gold: true },
];

const SIM_LEVS = [5, 10, 20, 50] as const;

interface RightPanelProps {
  open: boolean;
  onClose: () => void;
  symbol: string;
  symbolInput: string;
  onSymbolChange: (sym: string) => void;
  onSymbolSubmit: (sym: string) => void;
  onTzChange: (tz: TimezoneMode) => void;
  tz: TimezoneMode;
  listMode: ListMode;
  onSetListMode: (mode: ListMode) => void;
  trades: Trade[];
  reviews: PracticeRecord[];
  games: PracticeRecord[];
  feeRate: number;
  onStartRandomGame: () => void;
  onResetRun: () => void;
  onOpenAnalytics: () => void;
  onOpenReport: () => void;
}

export const RightPanel: React.FC<RightPanelProps> = ({
  open,
  onClose,
  symbol,
  symbolInput,
  onSymbolChange,
  onSymbolSubmit,
  onTzChange,
  tz,
  listMode,
  onSetListMode,
  trades,
  reviews,
  games,
  feeRate,
  onStartRandomGame,
  onResetRun,
  onOpenAnalytics,
  onOpenReport,
}) => {
  const dataset = useMemo(() => {
    if (listMode === "review") return { label: "복기", list: reviews, isReal: false, floorRatio: 0 };
    if (listMode === "game") return { label: "게임", list: games, isReal: false, floorRatio: 0.7 };
    return { label: "실제", list: trades, isReal: true, floorRatio: 0 };
  }, [listMode, trades, reviews, games]);

  const sim = useMemo(() => {
    if (!dataset.list.length) return null;
    return analyzeLevData(dataset.list, feeRate, dataset.isReal, {
      floorRatio: dataset.floorRatio,
      baseSeed: FIXED_SEED,
    });
  }, [dataset, feeRate]);

  const bestLev = useMemo(() => {
    if (!sim) return null;
    let bestLv: number | null = null;
    let bestEq = -Infinity;
    for (const lv of SIM_LEVS) {
      if (!sim.lq[lv] && sim.eq[lv] > bestEq) {
        bestEq = sim.eq[lv];
        bestLv = lv;
      }
    }
    return bestEq > 1 ? bestLv : null;
  }, [sim]);

  const dailyStats = useMemo(() => {
    const pad2 = (n: number) => String(n).padStart(2, "0");
    const keyOf = (ms: number) => {
      const p = tzParts(ms, tz);
      return `${p.y}-${pad2(p.m)}-${pad2(p.d)}`;
    };
    const todayKey = keyOf(Date.now());
    const byDay = new Map<string, { rev: number; gm: number }>();

    const add = (rec: PracticeRecord, kind: "rev" | "gm") => {
      const ms =
        (typeof rec.createdAt === "number" && rec.createdAt > 0
          ? rec.createdAt
          : pMs(rec.openTime, tz)) || Date.now();
      const k = keyOf(ms);
      const cur = byDay.get(k) || { rev: 0, gm: 0 };
      cur[kind]++;
      byDay.set(k, cur);
    };

    reviews.forEach((r) => add(r, "rev"));
    games.forEach((g) => add(g, "gm"));

    const today = byDay.get(todayKey) || { rev: 0, gm: 0 };
    const todayTotal = today.rev + today.gm;
    const recentDays = Array.from(byDay.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, 5)
      .map(([dateKey, c]) => ({
        dateKey,
        short: `${dateKey.slice(5, 7)}/${dateKey.slice(8, 10)}`,
        rev: c.rev,
        gm: c.gm,
        total: c.rev + c.gm,
        isToday: dateKey === todayKey,
      }));

    return { todayKey, todayRev: today.rev, todayGm: today.gm, todayTotal, recentDays };
  }, [reviews, games, tz]);

  if (!open) return null;

  return (
    <aside
      className="flex w-60 shrink-0 flex-col overflow-hidden border-l border-[var(--bd)] bg-[#0b0b0f]"
      aria-label="레버리지 비교 및 게임 패널"
    >
      <div className="flex items-center justify-between border-b border-[var(--bd)] px-2.5 py-2">
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-bold text-zinc-200">배율 비교 · 종목 · 게임</span>
          <button
            type="button"
            onClick={() => onTzChange(tz === "UTC" ? "LOCAL" : "UTC")}
            title="시간대 전환 (KST / UTC)"
            className="rounded px-1.5 py-0.5 text-[9.5px] font-mono-num text-zinc-300 bg-zinc-800/80 hover:bg-zinc-700"
          >
            {tz === "UTC" ? "UTC" : "KST"}
          </button>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="우측 패널 닫기"
          className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
        >
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="scroll-thin flex-1 flex flex-col gap-2 overflow-y-auto p-2">
        {/* Coin / Symbol Switcher */}
        <section
          className="rounded-lg border border-[var(--bd)] bg-[#0f0f14] p-2.5 space-y-2"
          aria-label="종목 변경"
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-bold text-zinc-300 whitespace-nowrap">종목 변경</span>
            <input
              id="symInputPanel"
              type="text"
              aria-label="종목 심볼 입력"
              value={symbolInput}
              onChange={(e) => onSymbolChange(e.target.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.currentTarget.blur();
                  onSymbolSubmit(symbolInput);
                }
              }}
              placeholder="BTCUSDT"
              className="w-24 rounded border border-[#2a2a36] bg-black px-1.5 py-0.5 font-mono-num text-[11px] font-bold text-zinc-100 placeholder:text-zinc-600 focus:border-sky-500 focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-6 gap-1" role="group" aria-label="인기 종목 선택">
            {POPULAR_SYMBOLS.map((item) => {
              const active = symbol.toUpperCase() === item.sym;
              return (
                <button
                  key={item.sym}
                  type="button"
                  title={item.title}
                  onClick={() => onSymbolSubmit(item.sym)}
                  className={`rounded py-1 text-[10px] font-bold transition-colors ${
                    active
                      ? item.gold
                        ? "bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/50"
                        : "bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/50"
                      : "bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* 5x / 10x / 20x / 50x Leverage What-If Simulator */}
        <section
          className="rounded-lg border border-[var(--bd)] bg-[#0f0f14] p-2.5 space-y-2"
          aria-label="레버리지 배율별 시뮬레이션"
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-bold text-zinc-200">배율별 가정 수익</span>
            <span className="text-[10px] text-zinc-400 font-mono-num">
              {dataset.label} {dataset.list.length}건
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1" role="tablist" aria-label="시뮬레이션 기준 데이터">
            {([
              ["real", "실제"],
              ["review", "복기"],
              ["game", "게임"],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={listMode === key}
                onClick={() => onSetListMode(key)}
                className={`rounded py-1 text-[10.5px] font-semibold transition-colors ${
                  listMode === key
                    ? "bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/50"
                    : "bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-1">
            {SIM_LEVS.map((lv) => {
              const eqVal = sim ? sim.eq[lv] : 1;
              const busted = sim ? sim.lq[lv] : false;
              const retPct = (eqVal - 1) * 100;
              const finalBal = FIXED_SEED * eqVal;
              const isBest = bestLev === lv;

              return (
                <div
                  key={lv}
                  className={`rounded-lg border px-2.5 py-1.5 tabular-nums transition-colors ${
                    busted
                      ? "border-rose-500/55 bg-rose-950/20"
                      : isBest
                        ? "border-emerald-500/55 bg-emerald-950/20"
                        : "border-[#24242f] bg-[#121218]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono-num text-xs font-extrabold text-zinc-100">{lv}배</span>
                      <span className="font-mono-num text-[10px] text-zinc-500">({lv}x)</span>
                      {isBest && (
                        <span className="rounded bg-emerald-500/20 px-1 py-0.5 text-[9px] font-bold text-emerald-300">
                          최고
                        </span>
                      )}
                      {busted && (
                        <span className="rounded bg-rose-500/20 px-1 py-0.5 text-[9px] font-bold text-rose-300">
                          청산
                        </span>
                      )}
                    </div>
                    <span className={`font-mono-num text-xs font-extrabold ${pnlClass(retPct)}`}>
                      {sim ? fP(retPct) : "-"}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between text-[10.5px]">
                    <span className="text-zinc-400">가정 시드</span>
                    <span className={`font-mono-num font-bold ${busted ? "text-rose-300" : "text-zinc-200"}`}>
                      {sim ? fM(finalBal) : "100,000원"}
                    </span>
                  </div>
                </div>
              );
            })}

            {/* Optimal Leverage card (Risk-Adjusted) */}
            <div className="rounded-lg border border-amber-500/55 bg-[#15120b] px-2.5 py-1.5 tabular-nums">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-extrabold text-amber-300">위험대비 최적</span>
                  <span className="rounded bg-amber-500/20 px-1 py-0.5 font-mono-num text-[10px] font-bold text-amber-200">
                    {sim ? (sim.bL > 0 ? `${sim.bL.toFixed(1)}x` : "0.0x") : "-"}
                  </span>
                </div>
                <span className={`font-mono-num text-xs font-extrabold ${sim ? pnlClass(sim.bP) : "text-zinc-400"}`}>
                  {sim ? fP(sim.bP) : "-"}
                </span>
              </div>
              <div className="mt-0.5 flex items-center justify-between text-[10px]">
                <span className="text-zinc-400">
                  {sim
                    ? sim.bL <= 0
                      ? "손실 구간 · 관망"
                      : `MDD ${(sim.bMdd * 100).toFixed(1)}%${
                          dataset.list.length < 10 ? ` · 표본 ${dataset.list.length}` : ""
                        }`
                    : "가정 시드"}
                </span>
                <span className="font-mono-num font-bold text-amber-200">
                  {sim ? fM(FIXED_SEED * sim.bE) : "100,000원"}
                </span>
              </div>
            </div>
          </div>

          {!sim && (
            <p className="text-center text-[10.5px] text-zinc-500 leading-snug pt-0.5">
              {dataset.label} 기록이 쌓이면 배율별 복리 결과가 자동 계산됩니다.
            </p>
          )}
        </section>

        {/* On-demand Analytics & Report Buttons */}
        <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="분석 및 리포트 열기">
          <button
            type="button"
            onClick={onOpenAnalytics}
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#2a2a36] bg-[#12121a] px-2 py-2 text-[11px] font-semibold text-zinc-200 transition-colors hover:border-sky-500/50 hover:bg-[#191924] hover:text-white"
          >
            <BarChart3 className="h-3.5 w-3.5 text-sky-400 shrink-0" aria-hidden="true" />
            <span className="truncate">비교 분석</span>
          </button>
          <button
            type="button"
            onClick={onOpenReport}
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#2a2a36] bg-[#12121a] px-2 py-2 text-[11px] font-semibold text-zinc-200 transition-colors hover:border-amber-500/50 hover:bg-[#191924] hover:text-white"
          >
            <FileText className="h-3.5 w-3.5 text-amber-400 shrink-0" aria-hidden="true" />
            <span className="truncate">상세 리포트</span>
          </button>
        </div>

        {/* Daily Practice Quota Tracker (100 trades/day) */}
        <section
          className={`rounded-lg border p-2.5 space-y-2 tabular-nums ${
            dailyStats.todayTotal >= DAILY_QUOTA
              ? "border-emerald-500/50 bg-[#0c1612]"
              : "border-[var(--bd)] bg-[#0f0f14]"
          }`}
          aria-label="일일 연습 할당량"
        >
          <div className="flex items-center justify-between gap-1 text-[11px]">
            <span className="font-bold text-zinc-200">오늘 연습</span>
            <div className="flex items-center gap-1.5">
              {dailyStats.todayTotal >= DAILY_QUOTA && (
                <span className="rounded bg-emerald-500/20 px-1 py-0.5 text-[9px] font-bold text-emerald-300">
                  달성
                </span>
              )}
              <span
                className={`font-mono-num font-extrabold ${
                  dailyStats.todayTotal >= DAILY_QUOTA ? "text-emerald-300" : "text-amber-300"
                }`}
              >
                {dailyStats.todayTotal} / {DAILY_QUOTA}
              </span>
            </div>
          </div>

          <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
            <div
              className={`h-full transition-all ${
                dailyStats.todayTotal >= DAILY_QUOTA ? "bg-emerald-400" : "bg-amber-400"
              }`}
              style={{ width: `${Math.min(100, (dailyStats.todayTotal / DAILY_QUOTA) * 100)}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-[10px] text-zinc-400">
            <span>
              복기 {dailyStats.todayRev} · 랜덤 {dailyStats.todayGm}
            </span>
            <span>
              {dailyStats.todayTotal >= DAILY_QUOTA
                ? "목표 완료"
                : `${DAILY_QUOTA - dailyStats.todayTotal}매매 남음`}
            </span>
          </div>

          {dailyStats.recentDays.length > 0 && (
            <div className="space-y-1 border-t border-zinc-800/80 pt-1.5">
              {dailyStats.recentDays.map((d) => {
                const done = d.total >= DAILY_QUOTA;
                return (
                  <div
                    key={d.dateKey}
                    className="flex items-center justify-between text-[10px]"
                  >
                    <span className={`font-mono-num ${d.isToday ? "font-bold text-zinc-100" : "text-zinc-400"}`}>
                      {d.short}
                      {d.isToday ? " (오늘)" : ""}
                    </span>
                    <span
                      className={`font-mono-num font-semibold ${
                        done ? "text-emerald-300" : "text-zinc-300"
                      }`}
                    >
                      {d.total}/{DAILY_QUOTA}
                      {done ? " ✓" : ""}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Simplified Chart Game Control: 30x / -30% ONLY */}
        <section className="mt-auto rounded-lg border border-purple-500/40 bg-[#120e1c] p-2.5 space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-bold text-purple-200">차트게임</span>
            <span className="rounded border border-amber-400/40 bg-amber-500/12 px-1.5 py-0.5 font-mono-num text-[10.5px] font-bold text-amber-300">
              30x · 청산 -30%
            </span>
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={onStartRandomGame}
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-purple-600 px-2 py-2 text-xs font-bold text-white transition-colors hover:bg-purple-500"
            >
              <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
              랜덤게임 (Q)
            </button>
            <button
              type="button"
              onClick={onResetRun}
              title="새 도전 (시드 10만원 초기화 · 최고기록 유지)"
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-700"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              R
            </button>
          </div>
        </section>
      </div>
    </aside>
  );
};
