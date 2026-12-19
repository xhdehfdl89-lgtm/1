import type { Candle, DataSourceKind, Timeframe } from "./types";
import { TFM, generateSyntheticCandles } from "./pure";

export interface FetchCandlesResult {
  candles: Candle[];
  apiUrl: string;
  source: DataSourceKind;
  hasMorePast: boolean;
  notice?: string;
}

const API_ENDPOINTS: Array<{ url: string; source: DataSourceKind }> = [
  { url: "https://fapi.binance.com/fapi/v1/klines", source: "fapi" },
  { url: "https://api.binance.com/api/v3/klines", source: "spot" },
];

const earliestCache: Record<string, number> = {};

function mapBinanceRows(rows: Array<Array<number | string>>, barMs: number): Candle[] {
  const out: Candle[] = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const t = Number(r[0]);
    if (!isFinite(t)) continue;
    out.push({
      time: t,
      open: Number(r[1]),
      high: Number(r[2]),
      low: Number(r[3]),
      close: Number(r[4]),
      volume: Number(r[5]) || 0,
      closeTime: Number(r[6]) || t + barMs - 1,
    });
  }
  return out;
}

function dedupeSort(candles: Candle[]): Candle[] {
  candles.sort((a, b) => a.time - b.time);
  const out: Candle[] = [];
  let lastT = -1;
  for (let i = 0; i < candles.length; i++) {
    if (candles[i].time !== lastT) {
      out.push(candles[i]);
      lastT = candles[i].time;
    }
  }
  return out;
}

async function fetchWithTimeout(url: string, timeoutMs = 6000): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchBackwardCandles(
  symbol: string,
  tf: Timeframe,
  endTimeMs: number,
  maxPages = 4,
): Promise<FetchCandlesResult> {
  const barMs = TFM[tf] || 900000;
  const curEnd = Math.min(Date.now(), endTimeMs);

  for (const ep of API_ENDPOINTS) {
    try {
      const collected: Candle[] = [];
      let ce = curEnd;
      let hitEnd = false;
      let ok = true;

      for (let page = 0; page < maxPages; page++) {
        const url = `${ep.url}?symbol=${encodeURIComponent(symbol)}&interval=${tf}&endTime=${Math.floor(ce)}&limit=1000`;
        const res = await fetchWithTimeout(url, 5500);
        if (!res.ok) {
          ok = false;
          break;
        }
        const data = (await res.json()) as Array<Array<number | string>>;
        if (!Array.isArray(data) || data.length === 0) {
          hitEnd = true;
          break;
        }
        collected.push(...mapBinanceRows(data, barMs));
        if (data.length < 1000) {
          hitEnd = true;
          break;
        }
        ce = Number(data[0][0]) - 1;
        if (ce < Date.UTC(2017, 0, 1)) {
          hitEnd = true;
          break;
        }
      }

      if (ok && collected.length > 0) {
        return {
          candles: dedupeSort(collected),
          apiUrl: ep.url,
          source: ep.source,
          hasMorePast: !hitEnd,
        };
      }
    } catch {
      // try next endpoint
    }
  }

  // Graceful deterministic offline practice fallback so users can still practice & inspect UI
  const synth = generateSyntheticCandles(symbol, tf, 480, curEnd);
  return {
    candles: synth,
    apiUrl: "",
    source: "sim",
    hasMorePast: false,
    notice: "실시간 시세 서버 연결이 제한되어 오프라인 연습 시뮬레이션 차트로 표시 중입니다. (CSV 열기 또는 재시도 가능)",
  };
}

export async function fetchOlderCandles(
  apiUrl: string,
  symbol: string,
  tf: Timeframe,
  beforeTimeMs: number,
  maxPages = 4,
): Promise<{ older: Candle[]; hitEnd: boolean }> {
  if (!apiUrl) return { older: [], hitEnd: true };
  const barMs = TFM[tf] || 900000;
  let ce = beforeTimeMs - 1;
  const collected: Candle[] = [];
  let hitEnd = false;

  try {
    for (let page = 0; page < maxPages; page++) {
      const url = `${apiUrl}?symbol=${encodeURIComponent(symbol)}&interval=${tf}&endTime=${Math.floor(ce)}&limit=1000`;
      const res = await fetchWithTimeout(url, 5500);
      if (!res.ok) break;
      const data = (await res.json()) as Array<Array<number | string>>;
      if (!Array.isArray(data) || data.length === 0) {
        hitEnd = true;
        break;
      }
      collected.push(...mapBinanceRows(data, barMs));
      if (data.length < 1000) {
        hitEnd = true;
        break;
      }
      ce = Number(data[0][0]) - 1;
      if (ce < Date.UTC(2017, 0, 1)) {
        hitEnd = true;
        break;
      }
    }
  } catch {
    // ignore transient error
  }
  return {
    older: dedupeSort(collected.filter((c) => c.time < beforeTimeMs)),
    hitEnd,
  };
}

export async function fetchFutureCandles(
  apiUrl: string,
  symbol: string,
  tf: Timeframe,
  afterTimeMs: number,
  maxPages = 2,
): Promise<Candle[]> {
  if (!apiUrl) return [];
  const barMs = TFM[tf] || 900000;
  let cs = afterTimeMs + 1;
  let lastSeen = afterTimeMs;
  const collected: Candle[] = [];
  try {
    for (let page = 0; page < maxPages; page++) {
      if (cs >= Date.now()) break;
      const url = `${apiUrl}?symbol=${encodeURIComponent(symbol)}&interval=${tf}&startTime=${Math.floor(cs)}&limit=1000`;
      const res = await fetchWithTimeout(url, 5500);
      if (!res.ok) break;
      const data = (await res.json()) as Array<Array<number | string>>;
      if (!Array.isArray(data) || data.length === 0) break;
      for (const row of mapBinanceRows(data, barMs)) {
        if (row.time > lastSeen) {
          collected.push(row);
          lastSeen = row.time;
        }
      }
      if (data.length < 1000) break;
      cs = lastSeen + 1;
    }
  } catch {
    // ignore
  }
  return collected;
}

export async function fetchLatestCandles(apiUrl: string, symbol: string, tf: Timeframe): Promise<Candle[]> {
  if (!apiUrl) return [];
  const barMs = TFM[tf] || 900000;
  try {
    const res = await fetchWithTimeout(`${apiUrl}?symbol=${encodeURIComponent(symbol)}&interval=${tf}&limit=3`, 4500);
    if (!res.ok) return [];
    const data = (await res.json()) as Array<Array<number | string>>;
    if (!Array.isArray(data)) return [];
    return mapBinanceRows(data, barMs);
  } catch {
    return [];
  }
}

export async function getEarliestListingTime(symbol: string): Promise<number> {
  if (earliestCache[symbol]) return earliestCache[symbol];
  let minT = Infinity;
  for (const ep of API_ENDPOINTS) {
    try {
      const res = await fetchWithTimeout(`${ep.url}?symbol=${encodeURIComponent(symbol)}&interval=1d&startTime=0&limit=1`, 4500);
      if (!res.ok) continue;
      const dt = (await res.json()) as Array<Array<number | string>>;
      if (Array.isArray(dt) && dt.length && Number(dt[0][0]) > 0) {
        minT = Math.min(minT, Number(dt[0][0]));
      }
    } catch {
      // ignore
    }
  }
  const ans = isFinite(minT) ? minT : Date.now() - 1095 * 86400000;
  earliestCache[symbol] = ans;
  return ans;
}
