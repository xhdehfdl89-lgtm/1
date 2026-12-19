export type Timeframe = "1m" | "5m" | "15m" | "1h" | "4h" | "1d" | "1w";
export type Side = "LONG" | "SHORT";
export type ListMode = "real" | "review" | "game";
export type TpFilter = "all" | "win" | "loss";
export type DrawTool = "cursor" | "hline" | "line" | "channel" | "rect" | "eraser";
export type TimezoneMode = "LOCAL" | "UTC";
export type GamePeriod = "ALL" | "2026" | "2025" | "2024" | "2023" | "2022" | "2021" | "2020" | "PRE2020";
export type DataSourceKind = "fapi" | "spot" | "csv" | "sim" | "none";

export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  closeTime: number;
}

export interface Trade {
  openTime: string;
  closeTime: string;
  date: string;
  symbol: string;
  side: Side;
  usedLev: number;
  entry: number | null;
  exit: number | null;
  pct: number;
  memo: string;
}

export interface PracticeRecord {
  id: string;
  createdAt: number;
  sessionId?: string;
  symbol: string;
  tf: Timeframe;
  openTime: number;
  closeTime: number;
  side: Side;
  usedLev: number;
  entry: number;
  exit: number;
  pct: number;
  durMs?: number;
  bars?: number;
  maePrice?: number;
  reason: string;
  // Review-specific fields
  targetIdx?: number | null;
  targetKey?: string | null;
  origSide?: Side | null;
  origLev?: number | null;
  origPct?: number | null;
  dirMatch?: boolean | null;
  verdict?: string;
  verdictCode?: string;
  onEntryBar?: boolean;
  // Game-specific fields
  isGame?: boolean;
  isPivot?: boolean;
  endBal?: number;
}

export interface SessionMeta {
  status: "active" | "done" | "bust" | "stopped";
  createdAt?: number;
  endedAt?: number;
  lev?: number;
  liq?: number;
}

export interface ArchiveSession {
  id: string;
  kind: "review" | "game";
  title: string;
  startMs: number;
  startTimeTxt: string;
  indices: number[];
  items: PracticeRecord[];
  count: number;
  wins: number;
  losses: number;
  wr: number;
  cumPct: number;
  finalBal: number;
  bust: boolean;
  bustAt: number | null;
  survival: number;
  status: "active" | "done" | "bust" | "stopped";
  lev: number;
  liq: number;
}

export interface PracticeArchive {
  reviews: PracticeRecord[];
  games: PracticeRecord[];
  sessMeta: Record<string, SessionMeta>;
  curRvSessId: string;
  curGmSessId: string;
  migrated: boolean;
}

export interface GameBest {
  bestSeed: number;
  bestWinRate: number;
  bestWinRateGames: number;
  bestStreak: number;
  bestSurvival: number;
  bestRunPct: number;
  bestStreakPct: number;
  curStreakPctEq: number;
  curStreak: number;
  curSurvival: number;
  curRunTrades: number;
  curRunWins: number;
  totalRuns: number;
  runId: number;
  runLev: number | null;
  runLiq: number | null;
  runPure: boolean;
  runMaxStreak: number;
  runStartSeed: number;
  runElapsedMs: number;
  runBars: number;
  lastRecordRunId: number | null;
}

export interface ChallengeRecord {
  lev: number;
  liq: number;
  bestRoi: number;
  bestRoiWr: number;
  bestRoiTrades: number;
  bestRoiSeed: number;
  runStartSeed: number;
  bestRoiMs: number;
  bestRoiBars: number;
  bestWr: number;
  bestWrTrades: number;
  bestTrades: number;
  bestStreak: number;
  runsCleared: number;
  updatedAt: number;
}

export interface DrawingItem {
  id?: number;
  symbol?: string;
  type: "hline" | "line" | "channel" | "rect";
  color: string;
  price?: number;
  t1?: number;
  p1?: number;
  t2?: number;
  p2?: number;
  dp?: number;
}

export interface DraftDrawing {
  type: "line" | "channel" | "rect";
  step?: number;
  color: string;
  t1: number;
  p1: number;
  t2?: number;
  p2?: number;
}

export interface ActivePosition {
  openIdx: number;
  openTime: number;
  side: Side;
  lev: number;
  entry: number;
  sl: number | null;
  tp: number | null;
  maeLow: number;
  maeHigh: number;
}

export interface PendingOrder {
  id: number;
  side: Side;
  price: number;
  lev: number;
  sl: number | null;
  tp: number | null;
}

export interface ChartTradeMarker {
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
}

export interface TargetTradeInfo {
  idx: number;
  openIdx: number;
  closeIdx: number;
}

export interface AppPersistedState {
  capital: number;
  trades: Trade[];
  reviews: PracticeRecord[];
  games: PracticeRecord[];
  gameSeed: number;
  gameBal: number;
  gameBest: GameBest;
  gameLev: number;
  feeRate: number;
  liqPct: number;
  chalRecords: Record<string, ChallengeRecord>;
  pinnedChalKey: string | null;
}

export interface LevRow {
  t: Trade | PracticeRecord;
  i: number;
  dt: string;
  bp: number;
  ap: number;
  al: boolean;
  res: Record<number, { p: number; l: boolean }>;
}

export interface LevAnalysis {
  rows: LevRow[];
  bR: number[];
  eq: Record<number, number>;
  lq: Record<number, boolean>;
  aE: number;
  aL: boolean;
  bL: number;
  bE: number;
  bP: number;
  bMdd: number;
  rawBL: number;
  hL: number;
  hP: number;
  mR: number;
  lLim: number;
}

export interface SummaryStats {
  n: number;
  wins: number;
  losses: number;
  wr: number;
  avg: number;
  avg1: number;
  cum: number;
  eq: number;
  maxLoss: number;
  liqs: number;
  pf: number;
}

export interface ChartOverlayPrefs {
  showEma20: boolean;
  showEma50: boolean;
  showEma200: boolean;
  showVolume: boolean;
  showAllRealTrades: boolean;
}

export interface CursorSnapshot {
  ms: number | null;
  price: number | null;
  inCandles: boolean;
  barOpen?: number;
  barHigh?: number;
  barLow?: number;
  barClose?: number;
  barVolume?: number;
}

export interface BackupPayload {
  version: number;
  exportedAt: string;
  state: AppPersistedState;
  archive: PracticeArchive;
  drawings: DrawingItem[];
}
