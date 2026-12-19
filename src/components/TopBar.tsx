import React from "react";
import {
  ClipboardPaste,
  Download,
  Keyboard,
  Maximize2,
  Minimize2,
  Plus,
  Upload,
} from "lucide-react";
import type { TimezoneMode } from "../engine/types";

const POPULAR_SYMBOLS = [
  { sym: "BTCUSDT", label: "BTC", title: "비트코인 (BTCUSDT)", gold: false },
  { sym: "ETHUSDT", label: "ETH", title: "이더리움 (ETHUSDT)", gold: false },
  { sym: "SOLUSDT", label: "SOL", title: "솔라나 (SOLUSDT)", gold: false },
  { sym: "XRPUSDT", label: "XRP", title: "리플 (XRPUSDT)", gold: false },
  { sym: "DOGEUSDT", label: "DOGE", title: "도지코인 (DOGEUSDT)", gold: false },
  { sym: "PAXGUSDT", label: "금", title: "금 / Gold (PAXGUSDT)", gold: true },
];

interface TopBarProps {
  symbol: string;
  tz: TimezoneMode;
  isFs: boolean;
  onSymbolChange: (sym: string) => void;
  onSymbolSubmit: (sym: string) => void;
  onTzChange: (tz: TimezoneMode) => void;
  onOpenPaste: () => void;
  onOpenAdd: () => void;
  onLoadCSV: (file: File | undefined) => void;
  onOpenBackup: () => void;
  onOpenShortcuts: () => void;
  onToggleFS: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  symbol,
  tz,
  isFs,
  onSymbolChange,
  onSymbolSubmit,
  onTzChange,
  onOpenPaste,
  onOpenAdd,
  onLoadCSV,
  onOpenBackup,
  onOpenShortcuts,
  onToggleFS,
}) => {
  const upperSym = symbol.toUpperCase();

  return (
    <header className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--bd)] bg-[var(--s1)] px-3 py-2">
      <div className="flex flex-wrap items-center gap-2 min-w-0">
        <span className="whitespace-nowrap shrink-0 text-sm font-extrabold tracking-tight text-zinc-100">
          매매 복기 &amp; 분석기
        </span>
        <div
          className="flex items-center gap-0.5 rounded-lg border border-[var(--bd)] bg-black p-0.5"
          role="group"
          aria-label="인기 종목 선택"
        >
          {POPULAR_SYMBOLS.map((item) => {
            const active = upperSym === item.sym;
            return (
              <button
                key={item.sym}
                type="button"
                title={item.title}
                onClick={() => onSymbolSubmit(item.sym)}
                className={`whitespace-nowrap shrink-0 rounded-md px-2 py-1 text-[11px] font-bold transition-colors ${
                  active
                    ? item.gold
                      ? "bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/50"
                      : "bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/50"
                    : "text-zinc-400 hover:bg-zinc-800/70 hover:text-zinc-200"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
        <label className="sr-only" htmlFor="symInput">
          종목 심볼
        </label>
        <input
          id="symInput"
          type="text"
          value={symbol}
          onChange={(e) => onSymbolChange(e.target.value.toUpperCase())}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.currentTarget.blur();
              onSymbolSubmit(symbol);
            }
          }}
          placeholder="BTCUSDT"
          className="w-24 rounded-lg border border-[var(--bd)] bg-black px-2 py-1 font-mono-num text-xs font-bold text-zinc-100 placeholder:text-zinc-600 focus:border-sky-500"
        />
        <label className="sr-only" htmlFor="tzSelect">
          시간대 선택
        </label>
        <select
          id="tzSelect"
          value={tz}
          onChange={(e) => onTzChange(e.target.value as TimezoneMode)}
          className="rounded-lg border border-[var(--bd)] bg-black px-2 py-1 text-xs font-medium text-zinc-200 focus:border-sky-500"
        >
          <option value="LOCAL">KST</option>
          <option value="UTC">UTC</option>
        </select>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={onOpenPaste}
          title="차트 더블클릭으로도 열립니다"
          className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-sky-600 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-500"
        >
          <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
          내역 붙여넣기
        </button>
        <button
          type="button"
          onClick={onOpenAdd}
          className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg border border-[var(--bd)] bg-[var(--s2)] px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-[var(--s3)]"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          1건 추가
        </button>
        <label className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap shrink-0 rounded-lg border border-[var(--bd)] bg-[var(--s2)] px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-[var(--s3)]">
          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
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
          className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg border border-[var(--bd)] bg-[var(--s2)] px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-[var(--s3)]"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          백업
        </button>
        <button
          type="button"
          onClick={onOpenShortcuts}
          aria-label="단축키 안내"
          title="단축키 안내 (?)"
          className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg border border-[var(--bd)] bg-[var(--s2)] px-2 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:bg-[var(--s3)]"
        >
          <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onToggleFS}
          title="단축키: Enter (전체화면 전환)"
          className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg border border-[var(--bd)] bg-[var(--s2)] px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-[var(--s3)]"
        >
          {isFs ? <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" /> : <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />}
          {isFs ? "축소" : "전체화면"}
        </button>
      </div>
    </header>
  );
};
