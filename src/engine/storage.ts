import type {
  AppPersistedState,
  BackupPayload,
  DrawingItem,
  PracticeArchive,
} from "./types";
import { FIXED_SEED, defBest, normalizeGameLev } from "./pure";

export const SK = "trading_tv_review_v1";
export const DK = "trading_tv_drawings_v1";
export const ARCH_KEY = "trading_tv_practice_archive_v1";

export function newArchSessId(kind: "review" | "game"): string {
  return `${kind}_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
}

export function loadJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw) as T;
  } catch {
    // ignore storage parse error
  }
  return fallback;
}

export function saveJSON(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota error
  }
}

export function loadPersistedState(): AppPersistedState {
  const loaded = loadJSON<Partial<AppPersistedState> & { practice?: Array<Record<string, unknown>> }>(SK, {});
  const trades = Array.isArray(loaded.trades) ? loaded.trades : [];
  const reviews = Array.isArray(loaded.reviews) ? [...loaded.reviews] : [];
  const games = Array.isArray(loaded.games) ? [...loaded.games] : [];

  if (Array.isArray(loaded.practice) && loaded.practice.length) {
    loaded.practice.forEach((p) => {
      if (p.isGame) games.push(p as unknown as AppPersistedState["games"][number]);
      else reviews.push(p as unknown as AppPersistedState["reviews"][number]);
    });
  }

  const oldSeed = typeof loaded.gameSeed === "number" && loaded.gameSeed >= 1000 ? loaded.gameSeed : FIXED_SEED;
  const gameSeed = FIXED_SEED;
  const capital = FIXED_SEED;
  const gameBest =
    loaded.gameBest && typeof loaded.gameBest === "object"
      ? { ...defBest(gameSeed), ...loaded.gameBest }
      : defBest(gameSeed);

  let gameBal = typeof loaded.gameBal === "number" && loaded.gameBal >= 0 ? loaded.gameBal : gameSeed;
  if ((gameBest.curRunTrades || 0) === 0) gameBal = gameSeed;
  else if (oldSeed !== gameSeed && oldSeed > 0) gameBal = Math.round(gameBal * (gameSeed / oldSeed));
  if (gameBest.bestSeed < gameSeed) gameBest.bestSeed = gameSeed;
  gameBest.runStartSeed = gameSeed;

  const gameLev = 30;
  const feeRate = typeof loaded.feeRate === "number" && loaded.feeRate >= 0 ? loaded.feeRate : 0.05;
  const liqPct = 30;

  if ((gameBest.curRunTrades || 0) > 0 && (gameBest.runLev !== 30 || gameBest.runLiq !== 30)) {
    gameBest.runPure = false;
  }

  const chalRecords =
    loaded.chalRecords && typeof loaded.chalRecords === "object" && !Array.isArray(loaded.chalRecords)
      ? loaded.chalRecords
      : {};
  const pinnedChalKey = typeof loaded.pinnedChalKey === "string" ? loaded.pinnedChalKey : null;

  const state: AppPersistedState = {
    capital,
    trades,
    reviews,
    games,
    gameSeed,
    gameBal,
    gameBest,
    gameLev,
    feeRate,
    liqPct,
    chalRecords,
    pinnedChalKey,
  };
  if (Array.isArray(loaded.practice)) saveJSON(SK, state);
  return state;
}

export function loadArchive(state: AppPersistedState): PracticeArchive {
  const raw = loadJSON<Partial<PracticeArchive> | null>(ARCH_KEY, null);
  if (raw && typeof raw === "object" && (raw.migrated || Array.isArray(raw.reviews) || Array.isArray(raw.games))) {
    return {
      reviews: Array.isArray(raw.reviews) ? raw.reviews : [],
      games: Array.isArray(raw.games) ? raw.games : [],
      sessMeta: raw.sessMeta && typeof raw.sessMeta === "object" && !Array.isArray(raw.sessMeta) ? raw.sessMeta : {},
      curRvSessId: typeof raw.curRvSessId === "string" ? raw.curRvSessId : newArchSessId("review"),
      curGmSessId: typeof raw.curGmSessId === "string" ? raw.curGmSessId : newArchSessId("game"),
      migrated: true,
    };
  }
  const fresh: PracticeArchive = {
    reviews: state.reviews.map((r) => ({ ...r })),
    games: state.games.map((g) => ({ ...g })),
    sessMeta: {},
    curRvSessId: newArchSessId("review"),
    curGmSessId: newArchSessId("game"),
    migrated: true,
  };
  saveJSON(ARCH_KEY, fresh);
  return fresh;
}

export function loadDrawings(): DrawingItem[] {
  const d = loadJSON<DrawingItem[]>(DK, []);
  return Array.isArray(d) ? d : [];
}

export function exportBackupJSON(
  state: AppPersistedState,
  archive: PracticeArchive,
  drawings: DrawingItem[],
): void {
  const payload: BackupPayload = {
    version: 2,
    exportedAt: new Date().toISOString(),
    state,
    archive,
    drawings,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `trading_review_backup_${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function parseBackupJSON(text: string): BackupPayload | null {
  try {
    const parsed = JSON.parse(text) as Partial<BackupPayload>;
    if (!parsed || typeof parsed !== "object" || !parsed.state) return null;
    if (!Array.isArray(parsed.state.trades)) return null;
    return {
      version: parsed.version || 2,
      exportedAt: parsed.exportedAt || new Date().toISOString(),
      state: parsed.state,
      archive: parsed.archive || {
        reviews: [],
        games: [],
        sessMeta: {},
        curRvSessId: newArchSessId("review"),
        curGmSessId: newArchSessId("game"),
        migrated: true,
      },
      drawings: Array.isArray(parsed.drawings) ? parsed.drawings : [],
    };
  } catch {
    return null;
  }
}
