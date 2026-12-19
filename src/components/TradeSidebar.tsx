import React, { useMemo, useState } from "react";
import { ArrowLeft, ChevronLeft, Trash2 } from "lucide-react";
import type {
  ArchiveSession,
  ListMode,
  PracticeRecord,
  TimezoneMode,
  TpFilter,
  Trade,
} from "../engine/types";
import {
  FIXED_SEED,
  analyzeLevData,
  fM,
  fP,
  fPr,
  fmtFullTime,
  pnlClass,
  resolveEffectiveLev,
  tzParts,
} from "../engine/pure";

interface TradeSidebarProps {
  open: boolean;
  onClose: () => void;
  listMode: ListMode;
  onSetListMode: (m: ListMode) => void;
  tpFilter: TpFilter;
  onSetTpFilter: (f: TpFilter) => void;
  trades: Trade[];
  selTradeIdx: number | null;
  onSelectTrade: (idx: number) => void;
  onDeleteRealBatch: (startIdx: number, endIdx: number) => void;
  sessions: ArchiveSession[];
  openSessionId: string | null;
  selectedSessionId: string | null;
  onSelectSession: (id: string) => void;
  onOpenSession: (id: string) => void;
  onCloseSessionView: () => void;
  onDeleteSession: (id: string) => void;
  onDeleteSessions: (ids: string[]) => void;
  onClearArchive: () => void;
  selArchIdx: number | null;
  onSelectArchRec: (idx: number) => void;
  onDeleteArchRec: (idx: number) => void;
  tz: TimezoneMode;
  feeRate: number;
  onOpenPaste: () => void;
  onOpenAdd: () => void;
  onLoadCSV: (file: File | undefined) => void;
  onOpenBackup: () => void;
  onOpenShortcuts: () => void;
  onToggleFS: () => void;
}

export const TradeSidebar: React.FC<TradeSidebarProps> = ({
  open,
  onClose,
  listMode,
  onSetListMode,
  tpFilter,
  onSetTpFilter,
  trades,
  selTradeIdx,
  onSelectTrade,
  onDeleteRealBatch,
  sessions,
  openSessionId,
  selectedSessionId,
  onSelectSession,
  onOpenSession,
  onCloseSessionView,
  onDeleteSession,
  onDeleteSessions,
  onClearArchive,
  selArchIdx,
  onSelectArchRec,
  onDeleteArchRec,
  tz,
  feeRate,
  onOpenPaste,
  onOpenAdd,
  onLoadCSV,
  onOpenBackup,
  onOpenShortcuts,
  onToggleFS,
}) => {
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmDelSess, setConfirmDelSess] = useState<string | null>(null);
  const [confirmDelPlate, setConfirmDelPlate] = useState<string | null>(null);
  const [confirmDelBatch, setConfirmDelBatch] = useState<number | null>(null);
  const [collapsedDates, setCollapsedDates] = useState<Record<string, boolean>>({});
  const [collapsedPlates, setCollapsedPlates] = useState<Record<string, boolean>>({});

  const floorRatio = listMode === "game" ? 0.7 : 0;

  const overallOpt = useMemo(() => {
    const allItems: Array<Trade | PracticeRecord> =
      listMode === "real" ? trades : sessions.flatMap((s) => s.items);
    if (!allItems.length) return null;
    const res = analyzeLevData(allItems, feeRate, listMode === "real", {
      floorRatio,
      baseSeed: FIXED_SEED,
    });
    return {
      count: allItems.length,
      bL: res.bL,
      bMdd: res.bMdd,
      hL: res.hL,
      bP: res.bP,
      bE: res.bE,
      lLim: res.lLim,
    };
  }, [listMode, trades, sessions, feeRate, floorRatio]);

  const setOptMap = useMemo(() => {
    const map = new Map<string, { bL: number; bP: number }>();
    if (listMode === "real") return map;
    for (const s of sessions) {
      if (!s.items.length) continue;
      const res = analyzeLevData(s.items, feeRate, false, {
        floorRatio,
        baseSeed: FIXED_SEED,
      });
      map.set(s.id, { bL: res.bL, bP: res.bP });
    }
    return map;
  }, [listMode, sessions, feeRate, floorRatio]);

  if (!open) return null;

  const activeSession =
    listMode !== "real" && openSessionId ? sessions.find((s) => s.id === openSessionId) || null : null;

  const countLabel =
    listMode === "real"
      ? `${trades.length}`
      : activeSession
        ? `${activeSession.count}건`
        : `${sessions.length}판`;

  const handleClearClick = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      setTimeout(() => setConfirmClear(false), 3000);
      return;
    }
    setConfirmClear(false);
    onClearArchive();
  };

  const handleDelSessClick = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirmDelSess !== id) {
      setConfirmDelSess(id);
      setTimeout(() => setConfirmDelSess((prev) => (prev === id ? null : prev)), 2600);
      return;
    }
    setConfirmDelSess(null);
    onDeleteSession(id);
  };

  const handleDelBatchClick = (batchIdx: number, startIdx: number, endIdx: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirmDelBatch !== batchIdx) {
      setConfirmDelBatch(batchIdx);
      setTimeout(() => setConfirmDelBatch((prev) => (prev === batchIdx ? null : prev)), 2600);
      return;
    }
    setConfirmDelBatch(null);
    onDeleteRealBatch(startIdx, endIdx);
  };

  const handleDelPlateClick = (plateKey: string, ids: string[], e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirmDelPlate !== plateKey) {
      setConfirmDelPlate(plateKey);
      setTimeout(() => setConfirmDelPlate((prev) => (prev === plateKey ? null : prev)), 2600);
      return;
    }
    setConfirmDelPlate(null);
    onDeleteSessions(ids);
  };

  const pad2 = (n: number) => String(n).padStart(2, "0");

  return (
    <aside
      className="flex w-60 shrink-0 flex-col overflow-hidden border-r border-[var(--bd)] bg-[#0b0b0f]"
      aria-label="매매 목록 사이드바"
    >
      <div className="flex items-center justify-between border-b border-[var(--bd)] px-2.5 py-2">
        <span className="text-xs font-bold text-zinc-200 tabular-nums">
          매매 목록 ({countLabel})
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="목록 닫기"
          className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
        >
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Mode segmented switch: 1 Real / 2 Review / 3 Random */}
      <div className="grid grid-cols-3 gap-1 border-b border-[var(--bd)] bg-[#0e0e13] p-1.5">
        {(
          [
            { id: "real", label: "1 실제", activeCls: "bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/50" },
            { id: "review", label: "2 복기", activeCls: "bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/50" },
            { id: "game", label: "3 랜덤", activeCls: "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/50" },
          ] as const
        ).map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => onSetListMode(m.id)}
            className={`whitespace-nowrap rounded-md px-1 py-1 text-[11px] font-bold transition-colors ${
              listMode === m.id ? m.activeCls : "bg-zinc-900/70 text-zinc-400 hover:text-zinc-200"
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* Overall Optimal Leverage summary banner */}
      <div
        className="border-b border-amber-500/35 bg-[#14110b] px-2.5 py-1.5 text-[10.5px] tabular-nums"
        aria-label="전체 최적 레버리지"
      >
        <div className="flex items-center justify-between gap-1.5 whitespace-nowrap">
          <span className="font-bold text-amber-300">
            전체 최적 레버리지
            <span className="ml-1 font-mono-num text-[9.5px] font-normal text-zinc-400">
              {overallOpt ? `${overallOpt.count}매매` : "0매매"}
            </span>
          </span>
          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono-num text-[10.5px] font-extrabold text-amber-200">
            {overallOpt ? (overallOpt.bL > 0 ? `${overallOpt.bL.toFixed(1)}x` : "0.0x") : "-"}
          </span>
        </div>
        <div className="mt-0.5 flex items-center justify-between gap-1 whitespace-nowrap text-[9.5px] text-zinc-400">
          <span>
            {overallOpt
              ? overallOpt.bL <= 0
                ? "손실 구간 · 관망"
                : `위험대비 · MDD ${(overallOpt.bMdd * 100).toFixed(1)}%${
                    overallOpt.count < 10 ? ` · 표본 ${overallOpt.count}` : ""
                  }`
              : "기록이 쌓이면 자동 계산"}
          </span>
          {overallOpt && (
            <span className={`font-mono-num font-bold ${pnlClass(overallOpt.bP)}`}>
              {fP(overallOpt.bP)}
            </span>
          )}
        </div>
      </div>

      {/* Opened session header */}
      {activeSession && (
        <div className="border-b border-[var(--bd)] bg-[#0d1118] px-2.5 py-2 text-[11px] tabular-nums">
          <div className="flex items-center gap-1.5 mb-1">
            <button
              type="button"
              onClick={onCloseSessionView}
              className="inline-flex items-center gap-0.5 rounded border border-sky-500/35 bg-sky-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300 hover:bg-sky-500/20"
            >
              <ArrowLeft className="h-3 w-3" aria-hidden="true" />
              판 목록
            </button>
            <span className="font-bold text-zinc-100 truncate">{activeSession.title}</span>
          </div>
          <div className="flex items-center justify-between text-zinc-400">
            <span>
              승률 <strong className="text-zinc-200">{activeSession.wr.toFixed(1)}%</strong> ({activeSession.wins}승 {activeSession.losses}패)
            </span>
            <strong className={pnlClass(activeSession.cumPct)}>{fP(activeSession.cumPct)}</strong>
          </div>
          <div className="flex items-center justify-between text-zinc-400 mt-0.5">
            <span>
              생존 {activeSession.survival}회
              {activeSession.bust ? " (파산)" : activeSession.status === "done" ? " (완주)" : ` (${activeSession.count}/100)`}
            </span>
            <span>{fM(activeSession.finalBal)}</span>
          </div>
        </div>
      )}

      {/* Archive info/clear bar when viewing session cards */}
      {listMode !== "real" && !activeSession && (
        <div className="flex items-center justify-between border-b border-[var(--bd)] bg-[#0e0e14] px-2.5 py-1.5 text-[10px] text-zinc-400">
          <span>날짜 → 100판(20×5) → 20세트</span>
          <button
            type="button"
            onClick={handleClearClick}
            className={`rounded px-1.5 py-0.5 font-semibold transition-colors ${
              confirmClear
                ? "bg-rose-600 text-white"
                : "border border-rose-500/35 bg-rose-500/12 text-rose-300 hover:bg-rose-500/20"
            }`}
          >
            {confirmClear ? "한번더 확인" : "초기화"}
          </button>
        </div>
      )}

      {/* Win/Loss filter (real trades or inside opened session) */}
      {(listMode === "real" || activeSession) && (
        <div className="flex gap-1 border-b border-[var(--bd)] bg-[#0b0b0f] p-1.5">
          {(
            [
              { id: "all", label: "전체" },
              { id: "win", label: "익절" },
              { id: "loss", label: "손절" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => onSetTpFilter(f.id)}
              className={`flex-1 rounded py-1 text-[11px] font-medium transition-colors ${
                tpFilter === f.id
                  ? "bg-zinc-800 text-zinc-100 ring-1 ring-zinc-700"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}

      {/* List content */}
      <div className="scroll-thin flex-1 space-y-1.5 overflow-y-auto p-1.5">
        {listMode === "real" ? (
          trades.length === 0 ? (
            <div className="px-3 py-8 text-center text-xs leading-relaxed text-zinc-500">
              등록된 매매가 없습니다.
              <br />
              하단 <strong className="text-zinc-300">내역 붙여넣기</strong> 또는
              <br />
              <strong className="text-zinc-300">Q</strong> 키로 랜덤게임을 시작하세요.
            </div>
          ) : (
            (() => {
              const filtered = trades
                .map((t, i) => ({ t, i }))
                .filter(({ t }) => (tpFilter === "win" ? t.pct >= 0 : tpFilter === "loss" ? t.pct < 0 : true));
              const totalBatches = Math.ceil(trades.length / 100);
              return Array.from({ length: totalBatches }, (_, bIdx) => {
                const startIdx = bIdx * 100;
                const endIdx = Math.min(trades.length, startIdx + 100);
                const chunkItems = filtered.filter(({ i }) => i >= startIdx && i < endIdx);
                if (!chunkItems.length) return null;
                return (
                  <div key={`real-batch-${bIdx}`} className="space-y-1.5">
                    <div className="flex items-center justify-between rounded-md border border-zinc-800/90 bg-[#0e0e14] px-2 py-1 text-[10px] text-zinc-400 tabular-nums">
                      <span className="font-semibold text-zinc-300">
                        {bIdx + 1}판 (#{startIdx + 1}~#{endIdx})
                      </span>
                      <button
                        type="button"
                        onClick={(e) => handleDelBatchClick(bIdx, startIdx, endIdx, e)}
                        aria-label={`실제 매매 ${bIdx + 1}판 삭제`}
                        className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-semibold transition-colors ${
                          confirmDelBatch === bIdx
                            ? "bg-rose-600 text-white"
                            : "text-rose-300/80 hover:bg-rose-500/20 hover:text-rose-200"
                        }`}
                      >
                        <Trash2 className="h-2.5 w-2.5" aria-hidden="true" />
                        {confirmDelBatch === bIdx ? "확인" : "판 삭제"}
                      </button>
                    </div>
                    {chunkItems.map(({ t, i }) => {
                      const selected = i === selTradeIdx;
                      const lg = t.side === "LONG";
                      return (
                        <button
                          key={`${t.openTime}_${i}`}
                          type="button"
                          onClick={() => onSelectTrade(i)}
                          className={`w-full rounded-lg border px-2.5 py-2 text-left transition-colors tabular-nums ${
                            selected
                              ? "border-sky-500/70 bg-sky-500/12"
                              : "border-zinc-800/80 bg-[#101015] hover:border-zinc-700 hover:bg-[#16161d]"
                          }`}
                        >
                          <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-0.5">
                            <span className="font-bold">#{i + 1}</span>
                            <span className="truncate font-mono-num">{(t.openTime || t.date || "").slice(5, 16)}</span>
                          </div>
                          <div className="flex items-center justify-between gap-1 text-xs">
                            <span className="truncate">
                              <span className={`font-bold ${lg ? "text-sky-400" : "text-amber-400"}`}>
                                {lg ? "롱" : "숏"} {resolveEffectiveLev(t, feeRate)}x
                              </span>{" "}
                              <span className="text-zinc-200 font-semibold">{t.symbol}</span>
                            </span>
                            <span className={`font-mono-num font-bold ${pnlClass(t.pct)}`}>{fP(t.pct)}</span>
                          </div>
                          <div className="mt-0.5 flex items-center justify-between gap-1 text-[10px] text-zinc-500 font-mono-num truncate">
                            <span>
                              {fPr(t.entry)} → {fPr(t.exit)}
                            </span>
                            {t.memo && <span className="truncate text-zinc-400 font-sans">{t.memo}</span>}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                );
              });
            })()
          )
        ) : activeSession ? (
          activeSession.indices
            .map((gi, pos) => ({ rec: activeSession.items[pos] as PracticeRecord, gi, pos }))
            .filter(({ rec }) => (tpFilter === "win" ? rec.pct >= 0 : tpFilter === "loss" ? rec.pct < 0 : true))
            .map(({ rec, gi, pos }) => {
              const selected = gi === selArchIdx;
              const lg = rec.side === "LONG";
              const dtRaw = typeof rec.openTime === "number" ? fmtFullTime(rec.openTime, tz, false) : String(rec.openTime || "");
              const subTag = listMode === "review" ? rec.verdict || rec.reason || "" : rec.reason || "";
              return (
                <div
                  key={rec.id || gi}
                  className={`rounded-lg border px-2 py-1.5 transition-colors tabular-nums ${
                    selected
                      ? "border-sky-500/70 bg-sky-500/12"
                      : "border-zinc-800/80 bg-[#101015] hover:border-zinc-700"
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] text-zinc-400">
                    <span className="font-bold">#{pos + 1}</span>
                    <div className="flex items-center gap-1">
                      <span className="font-mono-num">{dtRaw.slice(5, 16)}</span>
                      <button
                        type="button"
                        aria-label={`기록 #${pos + 1} 삭제`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteArchRec(gi);
                        }}
                        className="rounded p-0.5 text-zinc-500 hover:bg-rose-500/20 hover:text-rose-300"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectArchRec(gi)}
                    className="mt-0.5 w-full text-left"
                  >
                    <div className="flex items-center justify-between gap-1 text-xs">
                      <span className="truncate">
                        <span className={`font-bold ${lg ? "text-sky-400" : "text-amber-400"}`}>
                          {lg ? "롱" : "숏"} {rec.usedLev || 1}x
                        </span>{" "}
                        <span className="text-zinc-200 font-semibold">{rec.symbol}</span>{" "}
                        <span className="text-[10px] text-zinc-500">{rec.tf}</span>
                      </span>
                      <span className={`font-mono-num font-bold ${pnlClass(rec.pct)}`}>{fP(rec.pct)}</span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between text-[10px] text-zinc-500 font-mono-num">
                      <span>
                        {fPr(rec.entry)} → {fPr(rec.exit)}
                      </span>
                      {subTag && <span className="font-sans text-zinc-400 truncate max-w-[72px]">{subTag}</span>}
                    </div>
                  </button>
                </div>
              );
            })
        ) : sessions.length === 0 ? (
          <div className="px-3 py-8 text-center text-xs leading-relaxed text-zinc-500">
            {listMode === "game" ? (
              <>
                저장된 랜덤 연습 판이 없습니다.
                <br />
                <strong className="text-zinc-300">Q</strong> 키로 시작하면 20매매 세트(×5 = 100매매 1판)로 자동 저장됩니다.
              </>
            ) : (
              <>
                저장된 복기 연습 판이 없습니다.
                <br />
                <strong className="text-zinc-300">W</strong> 키로 복기 연습을 시작해 보세요.
              </>
            )}
          </div>
        ) : (
          (() => {
            const byDate = new Map<string, ArchiveSession[]>();
            for (const s of sessions) {
              const p = tzParts(s.startMs || Date.now(), tz);
              const dateKey = `${p.y}-${pad2(p.m)}-${pad2(p.d)}`;
              const arr = byDate.get(dateKey) || [];
              arr.push(s);
              byDate.set(dateKey, arr);
            }
            const dateKeys = Array.from(byDate.keys()).sort((a, b) => b.localeCompare(a));

            return dateKeys.map((dateKey) => {
              const daySets = byDate.get(dateKey) || [];
              const dateCollapsed = !!collapsedDates[dateKey];
              const plateCount = Math.ceil(daySets.length / 5);
              let dayTrades = 0;
              let dayWins = 0;
              let dayEq = 1;
              for (const s of daySets) {
                dayTrades += s.count;
                dayWins += s.wins;
                dayEq *= Math.max(0, 1 + s.cumPct / 100);
              }
              const dayWr = dayTrades ? (dayWins / dayTrades) * 100 : 0;
              const dayRoi = (dayEq - 1) * 100;

              return (
                <div key={dateKey} className="rounded-lg border border-zinc-800/90 bg-[#0d0d12] overflow-hidden">
                  {/* Level 1: Date Header */}
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedDates((prev) => ({ ...prev, [dateKey]: !prev[dateKey] }))
                    }
                    className="flex w-full items-center justify-between gap-1 bg-[#14141c] px-2.5 py-1.5 text-left text-[11px] hover:bg-[#1a1a24] tabular-nums"
                  >
                    <div className="min-w-0">
                      <div className="font-mono-num font-bold text-zinc-100">
                        {dateCollapsed ? "▸" : "▾"} {dateKey}
                      </div>
                      <div className="text-[10px] text-zinc-400">
                        {plateCount}판 · {daySets.length}세트 · {dayTrades}매매
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className={`font-mono-num text-[11px] font-bold ${pnlClass(dayRoi)}`}>
                        {fP(dayRoi)}
                      </div>
                      <div className="text-[10px] text-zinc-400">승률 {dayWr.toFixed(1)}%</div>
                    </div>
                  </button>

                  {!dateCollapsed && (
                    <div className="space-y-1.5 p-1.5">
                      {Array.from({ length: plateCount }, (_, pIdx) => {
                        const plateSets = daySets.slice(pIdx * 5, pIdx * 5 + 5);
                        const plateKey = `${dateKey}-plate-${pIdx}`;
                        const plateCollapsed = !!collapsedPlates[plateKey];
                        const plateIds = plateSets.map((s) => s.id);
                        let pTrades = 0;
                        let pWins = 0;
                        let pEq = 1;
                        for (const s of plateSets) {
                          pTrades += s.count;
                          pWins += s.wins;
                          pEq *= Math.max(0, 1 + s.cumPct / 100);
                        }
                        const pWr = pTrades ? (pWins / pTrades) * 100 : 0;
                        const pRoi = (pEq - 1) * 100;
                        const pFinal = Math.round(FIXED_SEED * pEq);
                        const pFull = plateSets.length === 5 && plateSets.every((s) => s.status === "done");
                        const pItems = plateSets.flatMap((s) => s.items);
                        const pOpt = pItems.length
                          ? analyzeLevData(pItems, feeRate, false, {
                              floorRatio,
                              baseSeed: FIXED_SEED,
                            })
                          : null;

                        return (
                          <div
                            key={plateKey}
                            className={`rounded-md border overflow-hidden ${
                              pFull ? "border-amber-500/45 bg-[#12100b]" : "border-zinc-700/70 bg-[#101016]"
                            }`}
                          >
                            {/* Level 2: 100-trade Plate (5 x 20-trade sets) */}
                            <div className="px-2 py-1.5 text-[10.5px] tabular-nums">
                              <div className="flex items-center justify-between gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCollapsedPlates((prev) => ({ ...prev, [plateKey]: !prev[plateKey] }))
                                  }
                                  className="min-w-0 flex-1 text-left flex items-center gap-1 whitespace-nowrap"
                                >
                                  <span className="font-bold text-zinc-100">
                                    {plateCollapsed ? "▸" : "▾"} {pIdx + 1}판 (100매매)
                                  </span>
                                  <span className={pFull ? "text-amber-300 font-semibold" : "text-sky-300"}>
                                    {plateSets.length}/5세트
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => handleDelPlateClick(plateKey, plateIds, e)}
                                  aria-label={`${dateKey} ${pIdx + 1}판 삭제`}
                                  className={`shrink-0 inline-flex items-center gap-0.5 whitespace-nowrap rounded px-1.5 py-0.5 text-[9.5px] font-semibold transition-colors ${
                                    confirmDelPlate === plateKey
                                      ? "bg-rose-600 text-white"
                                      : "text-rose-300/80 hover:bg-rose-500/20 hover:text-rose-200"
                                  }`}
                                >
                                  <Trash2 className="h-2.5 w-2.5" aria-hidden="true" />
                                  {confirmDelPlate === plateKey ? "확인" : "판 삭제"}
                                </button>
                              </div>
                              <div className="mt-0.5 flex items-center justify-between gap-1.5 whitespace-nowrap text-[10px] text-zinc-400">
                                <span className={`font-mono-num font-bold ${pnlClass(pRoi)}`}>
                                  {fP(pRoi)}
                                </span>
                                <span>승률 {pWr.toFixed(1)}%</span>
                                <span className="font-mono-num text-zinc-300">{fM(pFinal)}</span>
                              </div>
                              {pOpt && (
                                <div className="mt-1 flex items-center justify-between gap-1 whitespace-nowrap border-t border-zinc-800/70 pt-1 text-[9.5px]">
                                  <span className="text-amber-300/90 font-semibold">
                                    100매매 최적
                                  </span>
                                  <span className="font-mono-num font-bold text-amber-200">
                                    {pOpt.bL > 0 ? `${pOpt.bL.toFixed(1)}x` : "0.0x"}{" "}
                                    <span className={pnlClass(pOpt.bP)}>({fP(pOpt.bP)})</span>
                                  </span>
                                </div>
                              )}
                            </div>

                            {/* Level 3: Individual 20-trade Sets */}
                            {!plateCollapsed && (
                              <div className="space-y-1 border-t border-zinc-800/80 bg-black/25 p-1">
                                {plateSets.map((s, sIdx) => {
                                  const isSel = s.id === selectedSessionId;
                                  const sOpt = setOptMap.get(s.id) || null;
                                  const stLabel =
                                    s.status === "done"
                                      ? "완주"
                                      : s.status === "bust"
                                        ? "파산"
                                        : s.status === "active"
                                          ? `${s.count}/20`
                                          : `${s.count}/20`;
                                  return (
                                    <div
                                      key={s.id}
                                      className={`rounded border px-2 py-1 text-[10px] tabular-nums transition-colors ${
                                        isSel
                                          ? "border-sky-500/70 bg-sky-500/12"
                                          : "border-zinc-800/80 bg-[#111118] hover:border-zinc-700"
                                      }`}
                                    >
                                      <div className="flex items-center justify-between gap-1">
                                        <button
                                          type="button"
                                          onClick={() => onSelectSession(s.id)}
                                          onDoubleClick={() => onOpenSession(s.id)}
                                          className="flex items-center gap-1 font-semibold text-zinc-200 truncate"
                                        >
                                          <span>{sIdx + 1}세트</span>
                                          <span className="text-zinc-500 font-mono-num">{s.startTimeTxt}</span>
                                          <span
                                            className={
                                              s.status === "done"
                                                ? "text-emerald-300"
                                                : s.status === "bust"
                                                  ? "text-rose-300"
                                                  : "text-sky-300"
                                            }
                                          >
                                            {stLabel}
                                          </span>
                                        </button>
                                        <span className={`font-mono-num font-bold ${pnlClass(s.cumPct)}`}>
                                          {fP(s.cumPct)}
                                        </span>
                                      </div>
                                      <div className="mt-0.5 flex items-center justify-between gap-1 text-zinc-400">
                                        <span>
                                          승률 <strong className={s.wr >= 50 ? "text-sky-300" : "text-rose-300"}>{s.wr.toFixed(1)}%</strong> ({s.wins}승 {s.losses}패)
                                        </span>
                                        <div className="flex items-center gap-1 shrink-0">
                                          <button
                                            type="button"
                                            onClick={() => onOpenSession(s.id)}
                                            className="rounded border border-sky-500/35 bg-sky-500/12 px-1 py-0.25 text-[9.5px] font-semibold text-sky-300 hover:bg-sky-500/20"
                                          >
                                            열기
                                          </button>
                                          <button
                                            type="button"
                                            onClick={(e) => handleDelSessClick(s.id, e)}
                                            aria-label={`${dateKey} ${pIdx + 1}판 ${sIdx + 1}세트 삭제`}
                                            className={`rounded px-1 py-0.25 text-[9.5px] font-semibold ${
                                              confirmDelSess === s.id
                                                ? "bg-rose-600 text-white"
                                                : "text-zinc-500 hover:bg-rose-500/20 hover:text-rose-300"
                                            }`}
                                          >
                                            {confirmDelSess === s.id ? "확인" : "삭제"}
                                          </button>
                                        </div>
                                      </div>
                                      {sOpt && (
                                        <div className="mt-0.5 flex items-center justify-between gap-1 whitespace-nowrap text-[9.5px] text-zinc-500">
                                          <span>20매매 최적</span>
                                          <span className="font-mono-num font-semibold text-amber-200/90">
                                            {sOpt.bL > 0 ? `${sOpt.bL.toFixed(1)}x` : "0.0x"}{" "}
                                            <span className={pnlClass(sOpt.bP)}>({fP(sOpt.bP)})</span>
                                          </span>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            });
          })()
        )}
      </div>

      {/* Compact utility actions (moved from removed TopBar) */}
      <div className="border-t border-[var(--bd)] bg-[#09090d] p-1.5 space-y-1">
        <div className="grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={onOpenPaste}
            className="rounded bg-sky-600/90 hover:bg-sky-500 py-1 text-[10.5px] font-semibold text-white transition-colors"
          >
            내역 붙여넣기
          </button>
          <button
            type="button"
            onClick={onOpenAdd}
            className="rounded border border-[var(--bd)] bg-[var(--s2)] hover:bg-[var(--s3)] py-1 text-[10.5px] font-medium text-zinc-200 transition-colors"
          >
            + 1건 추가
          </button>
        </div>
        <div className="grid grid-cols-4 gap-1 text-[10px]">
          <label className="flex cursor-pointer items-center justify-center rounded border border-[var(--bd)] bg-[#121218] py-1 text-zinc-300 hover:bg-[#1a1a24]">
            CSV
            <input
              type="file"
              accept=".csv"
              className="hidden"
              onChange={(e) => {
                onLoadCSV(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          <button
            type="button"
            onClick={onOpenBackup}
            className="rounded border border-[var(--bd)] bg-[#121218] py-1 text-zinc-300 hover:bg-[#1a1a24]"
          >
            백업
          </button>
          <button
            type="button"
            onClick={onOpenShortcuts}
            className="rounded border border-[var(--bd)] bg-[#121218] py-1 text-zinc-300 hover:bg-[#1a1a24]"
          >
            단축키
          </button>
          <button
            type="button"
            onClick={onToggleFS}
            className="rounded border border-[var(--bd)] bg-[#121218] py-1 text-zinc-300 hover:bg-[#1a1a24]"
          >
            전체
          </button>
        </div>
      </div>
    </aside>
  );
};
