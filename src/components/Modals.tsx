import { useEffect, useState, type ReactNode } from "react";
import { Download, Upload, X } from "lucide-react";
import type { ChallengeRecord, Side, Trade } from "../engine/types";
import { SAMPLE_PASTE_TEXT, calcNetPct, inferLeverage, parseOrders, parsePositions } from "../engine/pure";
import { ChallengeMatrix } from "./AnalyticsSection";

interface ModalShellProps {
  open: boolean;
  title: string;
  onClose: () => void;
  wide?: boolean;
  children: ReactNode;
}

export function ModalShell({ open, title, onClose, wide = false, children }: ModalShellProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`w-full ${
          wide ? "max-w-6xl" : "max-w-xl"
        } max-h-[90vh] flex flex-col bg-[#0e0e13] border border-[#2a2a36] rounded-xl shadow-2xl overflow-hidden`}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#1f1f27] bg-[#0b0b0f]">
          <h2 className="text-[14px] font-semibold text-zinc-100">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="p-1 rounded text-zinc-400 hover:text-zinc-100 hover:bg-[#1a1a24]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 overflow-y-auto scroll-thin">{children}</div>
      </div>
    </div>
  );
}

export function PasteTradesModal({
  open,
  feeRate,
  onClose,
  onImport,
}: {
  open: boolean;
  feeRate: number;
  onClose: () => void;
  onImport: (trades: Trade[], overwrite: boolean, sortAsc: boolean) => void;
}) {
  const [text, setText] = useState("");
  const [defaultLev, setDefaultLev] = useState(10);
  const [sortAsc, setSortAsc] = useState(true);
  const [overwrite, setOverwrite] = useState(false);
  const [deductFee, setDeductFee] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = () => {
    setError(null);
    const trimmed = text.trim();
    if (!trimmed) {
      setError("거래 내역 텍스트를 입력해 주세요.");
      return;
    }
    const fee = deductFee ? feeRate : 0;
    let parsed = parseOrders(trimmed, defaultLev, fee);
    if (!parsed.length) parsed = parsePositions(trimmed, defaultLev, fee);
    if (!parsed.length) {
      setError("인식 가능한 거래 내역이 없습니다. 바이낸스 포지션/주문 내역 형식을 확인해 주세요.");
      return;
    }
    onImport(parsed, overwrite, sortAsc);
    setText("");
    onClose();
  };

  return (
    <ModalShell open={open} title="거래 내역 붙여넣기" onClose={onClose}>
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11.5px] text-zinc-400">
            바이낸스/선물 거래소의 주문·포지션 복사 텍스트를 붙여넣으면 자동으로 파싱합니다.
          </p>
          <button
            type="button"
            onClick={() => {
              setText(SAMPLE_PASTE_TEXT);
              setError(null);
            }}
            className="shrink-0 px-2.5 h-7 rounded border border-amber-400/40 bg-amber-400/10 hover:bg-amber-400/20 text-[11px] font-medium text-amber-200"
          >
            샘플 내역 채우기
          </button>
        </div>

        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={9}
          placeholder={`BTCUSDT Perpetual\n2026-12-16 09:15:00  91250.0  93420.0  Long\n+475.20 USDT (+23.76%)`}
          className="w-full rounded-md border border-[#262632] bg-[#08080b] p-3 text-xs font-mono-num text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-[#f5b82e]/60"
        />

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[11.5px] text-zinc-300">
          <label className="inline-flex items-center gap-1.5" title="내역에 배율이 없고 진입가·청산가·수익률로도 역산이 불가할 때만 적용됩니다.">
            <span>미감지 시 배율</span>
            <input
              type="number"
              min={1}
              max={125}
              value={defaultLev}
              onChange={(e) => setDefaultLev(Math.max(1, Number(e.target.value) || 10))}
              className="w-16 h-7 px-2 rounded border border-[#2a2a36] bg-[#121218] font-mono-num text-zinc-100"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={sortAsc}
              onChange={(e) => setSortAsc(e.target.checked)}
              className="accent-[#f5b82e]"
            />
            시간순 정렬
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={overwrite}
              onChange={(e) => setOverwrite(e.target.checked)}
              className="accent-[#f5b82e]"
            />
            기존 내역 덮어쓰기
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={deductFee}
              onChange={(e) => setDeductFee(e.target.checked)}
              className="accent-[#f5b82e]"
            />
            수수료 자동 차감 ({feeRate.toFixed(2)}%)
          </label>
        </div>

        <p className="text-[10.5px] text-emerald-300/90">
          배율이 표기되지 않은 내역도 진입가 · 청산가 · 수익률(%)이 있으면 실제 배율을 자동으로 역산합니다.
        </p>

        {error && (
          <div className="px-3 py-2 rounded border border-rose-500/40 bg-rose-500/10 text-xs text-rose-200">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#1e1e26]">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 h-8 rounded border border-[#2a2a36] bg-[#14141b] text-xs text-zinc-300 hover:bg-[#1e1e28]"
          >
            취소
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            className="px-4 h-8 rounded bg-[#f5b82e] hover:bg-[#facc15] text-xs font-semibold text-black"
          >
            분석 적용
          </button>
        </div>
      </div>
    </ModalShell>
  );
}

export function AddTradeModal({
  open,
  defaultSymbol,
  feeRate,
  onClose,
  onAdd,
}: {
  open: boolean;
  defaultSymbol: string;
  feeRate: number;
  onClose: () => void;
  onAdd: (trade: Trade) => void;
}) {
  const nowStr = () => {
    const d = new Date();
    const p = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:00`;
  };

  const [symbol, setSymbol] = useState(defaultSymbol || "BTCUSDT");
  const [side, setSide] = useState<Side>("LONG");
  const [lev, setLev] = useState(10);
  const [openTime, setOpenTime] = useState(nowStr());
  const [closeTime, setCloseTime] = useState(nowStr());
  const [entry, setEntry] = useState("");
  const [exit, setExit] = useState("");
  const [pct, setPct] = useState("");
  const [memo, setMemo] = useState("");

  useEffect(() => {
    if (open) {
      setSymbol(defaultSymbol || "BTCUSDT");
      setOpenTime(nowStr());
      setCloseTime(nowStr());
    }
  }, [open, defaultSymbol]);

  const inferredLev =
    entry && exit && pct !== ""
      ? inferLeverage(side, Number(entry), Number(exit), Number(pct), feeRate)
      : null;

  const handleAdd = () => {
    const en = entry ? Number(entry) : null;
    const ex = exit ? Number(exit) : null;
    let finalPct = pct !== "" ? Number(pct) : NaN;
    let finalLev = Math.max(1, lev || 1);
    if (isFinite(finalPct) && en && ex) {
      const auto = inferLeverage(side, en, ex, finalPct, feeRate);
      if (auto !== null) finalLev = auto;
    } else if (!isFinite(finalPct) && en && ex) {
      finalPct = calcNetPct(side, en, ex, finalLev, feeRate);
    }
    if (!isFinite(finalPct)) finalPct = 0;

    onAdd({
      openTime: openTime.trim() || nowStr(),
      closeTime: closeTime.trim() || openTime.trim() || nowStr(),
      date: (openTime.trim() || nowStr()).slice(0, 10),
      symbol: symbol.trim().toUpperCase() || "BTCUSDT",
      side,
      usedLev: finalLev,
      entry: en,
      exit: ex,
      pct: Math.round(finalPct * 100) / 100,
      memo: memo.trim(),
    });
    setEntry("");
    setExit("");
    setPct("");
    setMemo("");
    onClose();
  };

  return (
    <ModalShell open={open} title="+ 1건 매매 추가" onClose={onClose}>
      <div className="space-y-3 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          <label className="space-y-1">
            <span className="text-zinc-400">종목</span>
            <input
              type="text"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              className="w-full h-8 px-2.5 rounded border border-[#262632] bg-[#121218] font-mono-num text-zinc-100"
            />
          </label>
          <label className="space-y-1">
            <span className="text-zinc-400">포지션</span>
            <select
              value={side}
              onChange={(e) => setSide(e.target.value as Side)}
              className="w-full h-8 px-2 rounded border border-[#262632] bg-[#121218] text-zinc-100"
            >
              <option value="LONG">LONG</option>
              <option value="SHORT">SHORT</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="flex items-center justify-between gap-1 text-zinc-400">
              <span>배율</span>
              {inferredLev !== null && (
                <span className="font-mono-num text-[10px] font-bold text-emerald-300">
                  자동 {inferredLev}x
                </span>
              )}
            </span>
            <input
              type="number"
              min={1}
              max={125}
              value={inferredLev ?? lev}
              onChange={(e) => setLev(Math.max(1, Number(e.target.value) || 1))}
              className={`w-full h-8 px-2.5 rounded border bg-[#121218] font-mono-num text-zinc-100 ${
                inferredLev !== null ? "border-emerald-500/50" : "border-[#262632]"
              }`}
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <label className="space-y-1">
            <span className="text-zinc-400">진입 시각</span>
            <input
              type="text"
              value={openTime}
              onChange={(e) => setOpenTime(e.target.value)}
              className="w-full h-8 px-2.5 rounded border border-[#262632] bg-[#121218] font-mono-num text-zinc-100"
            />
          </label>
          <label className="space-y-1">
            <span className="text-zinc-400">청산 시각</span>
            <input
              type="text"
              value={closeTime}
              onChange={(e) => setCloseTime(e.target.value)}
              className="w-full h-8 px-2.5 rounded border border-[#262632] bg-[#121218] font-mono-num text-zinc-100"
            />
          </label>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <label className="space-y-1">
            <span className="text-zinc-400">진입가</span>
            <input
              type="number"
              step="any"
              value={entry}
              onChange={(e) => setEntry(e.target.value)}
              placeholder="92000"
              className="w-full h-8 px-2.5 rounded border border-[#262632] bg-[#121218] font-mono-num text-zinc-100"
            />
          </label>
          <label className="space-y-1">
            <span className="text-zinc-400">청산가</span>
            <input
              type="number"
              step="any"
              value={exit}
              onChange={(e) => setExit(e.target.value)}
              placeholder="94000"
              className="w-full h-8 px-2.5 rounded border border-[#262632] bg-[#121218] font-mono-num text-zinc-100"
            />
          </label>
          <label className="space-y-1">
            <span className="text-zinc-400">수익률% (자동계산 가능)</span>
            <input
              type="number"
              step="any"
              value={pct}
              onChange={(e) => setPct(e.target.value)}
              placeholder="비우면 자동계산"
              className="w-full h-8 px-2.5 rounded border border-[#262632] bg-[#121218] font-mono-num text-zinc-100"
            />
          </label>
        </div>

        <label className="block space-y-1">
          <span className="text-zinc-400">복기 메모</span>
          <input
            type="text"
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            placeholder="진입 근거, 아쉬운 점 등..."
            className="w-full h-8 px-2.5 rounded border border-[#262632] bg-[#121218] text-zinc-100"
          />
        </label>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#1e1e26]">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 h-8 rounded border border-[#2a2a36] bg-[#14141b] text-zinc-300 hover:bg-[#1e1e28]"
          >
            취소
          </button>
          <button
            type="button"
            onClick={handleAdd}
            className="px-4 h-8 rounded bg-[#f5b82e] hover:bg-[#facc15] font-semibold text-black"
          >
            추가
          </button>
        </div>
      </div>
    </ModalShell>
  );
}

export function BackupModal({
  open,
  tradeCount,
  reviewCount,
  gameCount,
  drawingCount,
  onClose,
  onExportJSON,
  onRestoreFile,
}: {
  open: boolean;
  tradeCount: number;
  reviewCount: number;
  gameCount: number;
  drawingCount: number;
  onClose: () => void;
  onExportJSON: () => void;
  onRestoreFile: (file: File) => void;
}) {
  return (
    <ModalShell open={open} title="백업 / 복원 (JSON)" onClose={onClose}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono-num">
          <div className="p-2.5 rounded border border-[#22222c] bg-[#121218]">
            <div className="text-zinc-500 text-[10.5px] font-sans">실제 매매</div>
            <div className="text-sm font-bold text-zinc-100">{tradeCount}건</div>
          </div>
          <div className="p-2.5 rounded border border-[#22222c] bg-[#121218]">
            <div className="text-zinc-500 text-[10.5px] font-sans">복기 기록</div>
            <div className="text-sm font-bold text-sky-300">{reviewCount}건</div>
          </div>
          <div className="p-2.5 rounded border border-[#22222c] bg-[#121218]">
            <div className="text-zinc-500 text-[10.5px] font-sans">게임 기록</div>
            <div className="text-sm font-bold text-emerald-300">{gameCount}건</div>
          </div>
          <div className="p-2.5 rounded border border-[#22222c] bg-[#121218]">
            <div className="text-zinc-500 text-[10.5px] font-sans">차트 작도</div>
            <div className="text-sm font-bold text-amber-300">{drawingCount}개</div>
          </div>
        </div>

        <p className="text-zinc-400 leading-relaxed">
          모든 매매 기록, 공식 최고기록, 100판 아카이브 및 차트 드로잉을 JSON 파일로 저장하거나 다시 불러올 수 있습니다.
        </p>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onExportJSON}
            className="inline-flex items-center gap-1.5 px-4 h-9 rounded bg-[#f5b82e] hover:bg-[#facc15] font-semibold text-black"
          >
            <Download className="w-4 h-4" />
            JSON 백업 내려받기
          </button>
          <label className="inline-flex items-center gap-1.5 px-4 h-9 rounded border border-[#2d2d3b] bg-[#14141b] hover:bg-[#1f1f2a] text-zinc-100 cursor-pointer">
            <Upload className="w-4 h-4" />
            JSON 파일로 복원
            <input
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  onRestoreFile(file);
                  e.target.value = "";
                }
              }}
            />
          </label>
        </div>
      </div>
    </ModalShell>
  );
}

export function ShortcutsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const rows: Array<[string, string]> = [
    ["1 / 2 / 3", "목록 전환: 실제 목록 / 복기 목록 / 랜덤 목록"],
    ["Numpad 1 / 2 / 3 / 4", "타임프레임 전환: 15분 / 1시간 / 4시간 / 일봉"],
    ["E", "지정가 취소 / 포지션 청산"],
    ["← / →", "이전 / 다음 매매 이동"],
    ["A / S", "차트 최대 축소 (우측 30% 여백 고정)"],
    ["W", "현재 구간에서 블라인드 복기 연습 시작"],
    ["Q", "랜덤 과거 시점 차트 게임 시작"],
    ["R", "현재 100판 도전 시드 초기화 (100,000원)"],
    ["Space / ] / .", "다음 봉 진행 (+1봉)"],
    ["[ / ,", "이전 봉 되돌리기 (-1봉)"],
    ["↑ / ↓", "지정가 주문 배치 및 가격 미세 조절"],
    ["Shift + 드래그 / ↑↓", "예약 손절(SL) 이동 (현재가 초과 시 자동 역스위칭 익절)"],
    ["Tab (또는 Shift+←/→)", "SL ↔ TP 조절 대상 전환"],
    ["Backspace", "지정가 취소 / 포지션 청산 / 선택 그림 삭제"],
    ["Ctrl/Cmd + Z", "마지막 그림 실행 취소"],
    ["Enter", "차트 전체화면 토글"],
    ["Esc", "메뉴/선택/그리기/전체화면/모달 닫기"],
    ["?", "단축키 안내 열기"],
  ];

  return (
    <ModalShell open={open} title="키보드 단축키 안내" onClose={onClose}>
      <div className="divide-y divide-[#1a1a22] text-xs">
        {rows.map(([k, desc]) => (
          <div key={k} className="flex items-center justify-between gap-4 py-2">
            <kbd className="px-2 py-0.5 rounded border border-[#2f2f3c] bg-[#16161e] text-[#f5b82e] font-mono-num text-[11px] shrink-0">
              {k}
            </kbd>
            <span className="text-zinc-300 text-right">{desc}</span>
          </div>
        ))}
      </div>
    </ModalShell>
  );
}

export function MatrixModal({
  open,
  chalRecords,
  pinnedChalKey,
  activeLev,
  activeLiq,
  onSelectCondition,
  onStartFreshRun,
  onTogglePin,
  onResetRecords,
  onClose,
}: {
  open: boolean;
  chalRecords: Record<string, ChallengeRecord>;
  pinnedChalKey: string | null;
  activeLev: number;
  activeLiq: number;
  onSelectCondition: (lev: number, liq: number) => void;
  onStartFreshRun: (lev: number, liq: number) => void;
  onTogglePin: (key: string) => void;
  onResetRecords: () => void;
  onClose: () => void;
}) {
  return (
    <ModalShell open={open} title="30x · -30% 최고기록" onClose={onClose} wide>
      <ChallengeMatrix
        chalRecords={chalRecords}
        pinnedChalKey={pinnedChalKey}
        activeLev={activeLev}
        activeLiq={activeLiq}
        onSelectCondition={(lv, lq) => {
          onSelectCondition(lv, lq);
          onClose();
        }}
        onStartFreshRun={(lv, lq) => {
          onStartFreshRun(lv, lq);
          onClose();
        }}
        onTogglePin={onTogglePin}
        onResetRecords={onResetRecords}
      />
    </ModalShell>
  );
}
