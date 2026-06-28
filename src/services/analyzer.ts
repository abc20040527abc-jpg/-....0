import type { LiveAnalysisResult, MarketCandle, ScoreCondition } from "../types/market";
import { fetchBingXKlines, fetchBingXTicker } from "./bingx";

const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / Math.max(values.length, 1);

const ema = (values: number[], length: number) => {
  if (values.length === 0) return 0;
  const multiplier = 2 / (length + 1);
  return values.reduce((previous, value, index) => (index === 0 ? value : value * multiplier + previous * (1 - multiplier)), values[0]);
};

const atr = (candles: MarketCandle[], length = 14) => {
  const slice = candles.slice(-length - 1);
  const ranges = slice.slice(1).map((candle, index) => {
    const previousClose = slice[index].close;
    return Math.max(candle.high - candle.low, Math.abs(candle.high - previousClose), Math.abs(candle.low - previousClose));
  });
  return average(ranges);
};

const format = (value: number) => value.toFixed(value > 100 ? 1 : 3);

const mockCandles = (symbol: string): MarketCandle[] => {
  const base = symbol === "ETHUSDT" ? 3380 : symbol === "SOLUSDT" ? 143 : 64200;
  return Array.from({ length: 220 }, (_, index) => {
    const wave = Math.sin(index / 8) * base * 0.01;
    const drift = index * base * 0.00012;
    const close = base + wave + drift;
    const open = close - Math.sin(index / 5) * base * 0.002;
    const high = Math.max(open, close) + base * (0.002 + (index % 5) * 0.0003);
    const low = Math.min(open, close) - base * (0.002 + (index % 4) * 0.00025);
    const volume = 1000 + Math.abs(Math.sin(index / 6)) * 900 + (index > 205 ? 480 : 0);
    return { time: Date.now() - (220 - index) * 15 * 60 * 1000, open, high, low, close, volume };
  });
};

const getCandles = async (symbol: string) => {
  try {
    const candles = await fetchBingXKlines(symbol);
    const lastPrice = await fetchBingXTicker(symbol);
    const latest = candles[candles.length - 1];
    candles[candles.length - 1] = {
      ...latest,
      close: lastPrice,
      high: Math.max(latest.high, lastPrice),
      low: Math.min(latest.low, lastPrice),
    };
    return {
      candles,
      source: "BingX public API" as const,
    };
  } catch {
    return {
      candles: mockCandles(symbol),
      source: "Mock fallback" as const,
    };
  }
};

export async function analyzeSymbol(symbol: string): Promise<LiveAnalysisResult> {
  const { candles, source } = await getCandles(symbol);
  const closes = candles.map((candle) => candle.close);
  const latest = candles[candles.length - 1];
  const previous = candles[candles.length - 2];
  const previousWindow = candles.slice(-28, -2);
  const previousHigh = Math.max(...previousWindow.map((candle) => candle.high));
  const previousLow = Math.min(...previousWindow.map((candle) => candle.low));
  const ema200 = ema(closes, Math.min(200, closes.length));
  const currentAtr = atr(candles);
  const atrPercent = currentAtr / latest.close;
  const averageVolume = average(candles.slice(-30, -1).map((candle) => candle.volume));
  const volumeExpansion = latest.volume > averageVolume * 1.18;
  const liquiditySweepLow = latest.low < previousLow && latest.close > previousLow;
  const liquiditySweepHigh = latest.high > previousHigh && latest.close < previousHigh;
  const bullishStructure = latest.close > previousHigh || (latest.close > previous.close && latest.close > ema200);
  const bearishStructure = latest.close < previousLow || (latest.close < previous.close && latest.close < ema200);
  const direction = latest.close >= ema200 ? "Long" : "Short";
  const trendPassed = direction === "Long" ? latest.close > ema200 : latest.close < ema200;
  const structurePassed = direction === "Long" ? bullishStructure : bearishStructure;
  const sweepPassed = direction === "Long" ? liquiditySweepLow : liquiditySweepHigh;
  const atrReasonable = atrPercent > 0.002 && atrPercent < 0.045;
  const zoneRetest = direction === "Long" ? latest.low <= ema200 * 1.01 : latest.high >= ema200 * 0.99;

  const scoreBreakdown: ScoreCondition[] = [
    {
      key: "ema200",
      label: "EMA200 趨勢符合",
      maxPoints: 20,
      points: trendPassed ? 20 : 0,
      passed: trendPassed,
      detail: latest.close >= ema200 ? `價格 ${format(latest.close)} 在 EMA200 ${format(ema200)} 上方` : `價格 ${format(latest.close)} 在 EMA200 ${format(ema200)} 下方`,
    },
    {
      key: "structure",
      label: "BOS / CHOCH 結構確認",
      maxPoints: 20,
      points: structurePassed ? 20 : 0,
      passed: structurePassed,
      detail: structurePassed ? "短線結構與方向一致" : "尚未突破前段高低點，結構確認不足",
    },
    {
      key: "liquidity",
      label: "Liquidity Sweep 流動性掃單",
      maxPoints: 20,
      points: sweepPassed ? 20 : 0,
      passed: sweepPassed,
      detail: sweepPassed ? "已偵測到掃流動性後收回" : `前高 ${format(previousHigh)} / 前低 ${format(previousLow)} 尚未形成有效掃單`,
    },
    {
      key: "zone",
      label: "OB 或 FVG 回踩區",
      maxPoints: 20,
      points: zoneRetest ? 20 : 0,
      passed: zoneRetest,
      detail: zoneRetest ? "價格接近 EMA/回踩參考區" : "尚未回到合理回踩區，追價風險較高",
    },
    {
      key: "volume",
      label: "成交量放大",
      maxPoints: 10,
      points: volumeExpansion ? 10 : 0,
      passed: volumeExpansion,
      detail: `最新量 ${latest.volume.toFixed(2)} / 30 根均量 ${averageVolume.toFixed(2)}`,
    },
    {
      key: "atr",
      label: "ATR 波動合理",
      maxPoints: 10,
      points: atrReasonable ? 10 : 0,
      passed: atrReasonable,
      detail: `ATR ${format(currentAtr)}，約 ${(atrPercent * 100).toFixed(2)}%`,
    },
  ];

  const normalizedScore = scoreBreakdown.reduce((sum, item) => sum + item.points, 0);
  const riskDistance = Math.max(currentAtr * 1.15, latest.close * 0.006);
  const stopLoss = direction === "Long" ? latest.close - riskDistance : latest.close + riskDistance;
  const takeProfit = direction === "Long" ? latest.close + riskDistance * 1.5 : latest.close - riskDistance * 1.5;
  const status = normalizedScore >= 80 ? "高品質訊號" : normalizedScore >= 70 ? "可觀察" : "等待確認";
  const riskLevel = normalizedScore >= 80 && atrReasonable ? "中" : normalizedScore >= 70 ? "中" : "高";

  return {
    symbol,
    exchange: "BingX",
    direction,
    score: normalizedScore,
    entry: Number(format(latest.close)),
    stopLoss: Number(format(stopLoss)),
    takeProfit: Number(format(takeProfit)),
    rMultiple: 1.5,
    trendStatus: latest.close > ema200 ? "價格站上 EMA200" : "價格跌破 EMA200",
    volumeStatus: volumeExpansion ? "成交量放大" : "成交量未明顯放大",
    riskLevel,
    status,
    source,
    updatedAt: new Date().toLocaleString("zh-TW", { hour12: false }),
    dataTime: new Date(latest.time).toLocaleString("zh-TW", { hour12: false }),
    timeframe: "15m",
    lastPrice: latest.close,
    ema200,
    atr: currentAtr,
    atrPercent,
    previousHigh,
    previousLow,
    averageVolume,
    latestVolume: latest.volume,
    riskDistance,
    structureStatus: structurePassed ? "結構確認" : "結構未確認",
    liquidityStatus: sweepPassed ? "已掃流動性" : "未掃流動性",
    zoneStatus: zoneRetest ? "接近回踩區" : "未回踩到位",
    scoreBreakdown,
    notes: [
      source === "BingX public API" ? "資料來自 BingX 公開行情端點" : "BingX 端點不可用時使用 mock fallback",
      status === "高品質訊號" ? "分數達到 80 以上，可列入人工複核清單" : "分數未達 80，不列為高品質訊號",
      "此結果只做策略分析，不代表下單建議。",
    ],
  };
}

export async function analyzeSymbols(symbols: string[]) {
  return Promise.all(symbols.map((symbol) => analyzeSymbol(symbol)));
}

export async function analyzeSymbolsWithProgress(
  symbols: string[],
  onProgress: (completed: number, total: number) => void,
  concurrency = 5,
) {
  const results: LiveAnalysisResult[] = [];
  let cursor = 0;
  let completed = 0;

  const worker = async () => {
    while (cursor < symbols.length) {
      const symbol = symbols[cursor];
      cursor += 1;
      try {
        results.push(await analyzeSymbol(symbol));
      } finally {
        completed += 1;
        onProgress(completed, symbols.length);
      }
    }
  };

  const workers = Array.from({ length: Math.min(concurrency, symbols.length) }, () => worker());
  await Promise.all(workers);
  return results.sort((a, b) => b.score - a.score || a.symbol.localeCompare(b.symbol));
}
