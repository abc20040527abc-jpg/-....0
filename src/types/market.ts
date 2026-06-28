import type { SignalDirection, SignalStatus, RiskLevel } from "./signal";

export interface MarketCandle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface ScoreCondition {
  key: string;
  label: string;
  points: number;
  maxPoints: number;
  passed: boolean;
  detail: string;
}

export interface LiveAnalysisResult {
  symbol: string;
  exchange: "BingX";
  direction: SignalDirection;
  score: number;
  entry: number;
  stopLoss: number;
  takeProfit: number;
  rMultiple: number;
  trendStatus: string;
  volumeStatus: string;
  riskLevel: RiskLevel;
  status: SignalStatus;
  source: "BingX public API" | "Mock fallback";
  updatedAt: string;
  dataTime: string;
  timeframe: string;
  lastPrice: number;
  ema200: number;
  atr: number;
  atrPercent: number;
  previousHigh: number;
  previousLow: number;
  averageVolume: number;
  latestVolume: number;
  riskDistance: number;
  structureStatus: string;
  liquidityStatus: string;
  zoneStatus: string;
  scoreBreakdown: ScoreCondition[];
  notes: string[];
}
