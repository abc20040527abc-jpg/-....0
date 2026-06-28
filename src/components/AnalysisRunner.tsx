import { useState } from "react";
import { CheckCircle2, Database, Play, RefreshCcw, ShieldAlert, XCircle } from "lucide-react";
import { primaryExchange } from "../data/exchange";
import { fetchBingXContracts } from "../services/bingx";
import { analyzeSymbols, analyzeSymbolsWithProgress } from "../services/analyzer";
import type { LiveAnalysisResult, ScoreCondition } from "../types/market";
import { Badge } from "./Badge";
import { ScoreBar } from "./ScoreBar";

const coreWatchlist = ["BTCUSDT", "ETHUSDT", "SOLUSDT"];

type ScanMode = "core" | "all";

const formatPrice = (value: number) =>
  new Intl.NumberFormat("en-US", {
    maximumFractionDigits: value > 100 ? 1 : 3,
  }).format(value);

export function AnalysisRunner() {
  const [results, setResults] = useState<LiveAnalysisResult[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [lastRun, setLastRun] = useState<string | null>(null);
  const [scanMode, setScanMode] = useState<ScanMode>("core");
  const [progress, setProgress] = useState({ completed: 0, total: 0 });
  const [error, setError] = useState<string | null>(null);

  const runCoreAnalysis = async () => {
    setScanMode("core");
    setIsRunning(true);
    setError(null);
    setProgress({ completed: 0, total: coreWatchlist.length });
    try {
      const nextResults = await analyzeSymbols(coreWatchlist);
      setResults(nextResults.sort((a, b) => b.score - a.score));
      setProgress({ completed: coreWatchlist.length, total: coreWatchlist.length });
      setLastRun(new Date().toLocaleString("zh-TW", { hour12: false }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "核心清單分析失敗");
    } finally {
      setIsRunning(false);
    }
  };

  const runAllAnalysis = async () => {
    setScanMode("all");
    setIsRunning(true);
    setError(null);
    setResults([]);
    try {
      const contracts = await fetchBingXContracts();
      const symbols = contracts.map((contract) => contract.symbol);
      setProgress({ completed: 0, total: symbols.length });
      const nextResults = await analyzeSymbolsWithProgress(symbols, (completed, total) => {
        setProgress({ completed, total });
      });
      setResults(nextResults);
      setLastRun(new Date().toLocaleString("zh-TW", { hour12: false }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "全部幣種掃描失敗");
    } finally {
      setIsRunning(false);
    }
  };

  const highQualityCount = results.filter((result) => result.status === "高品質訊號").length;
  const observableCount = results.filter((result) => result.status === "可觀察").length;
  const highRiskCount = results.filter((result) => result.riskLevel === "高").length;
  const progressPercent = progress.total > 0 ? Math.round((progress.completed / progress.total) * 100) : 0;

  return (
    <div className="mb-6 rounded-lg border border-terminal-cyan/20 bg-gradient-to-br from-terminal-cyan/10 via-terminal-panel to-terminal-violet/10 p-4 shadow-violet">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div>
          <p className="text-sm font-semibold text-white">BingX 分析控制台</p>
          <p className="mt-1 text-sm leading-6 text-slate-400">
            可掃描核心清單，也可抓取 BingX 全部 USDT 永續合約逐一計算 EMA200、結構、流動性、回踩區、成交量與 ATR。
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={runCoreAnalysis}
            disabled={isRunning}
            className="inline-flex items-center justify-center gap-2 rounded-md border border-terminal-green/40 bg-terminal-green px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isRunning && scanMode === "core" ? <RefreshCcw size={17} className="animate-spin" /> : <Play size={17} />}
            核心清單
          </button>
          <button
            type="button"
            onClick={runAllAnalysis}
            disabled={isRunning}
            className="inline-flex items-center justify-center gap-2 rounded-md border border-terminal-cyan/40 bg-terminal-cyan/10 px-4 py-3 text-sm font-semibold text-terminal-cyan transition hover:bg-terminal-cyan/20 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isRunning && scanMode === "all" ? <RefreshCcw size={17} className="animate-spin" /> : <Database size={17} />}
            掃描全部 BingX
          </button>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
        <Badge tone="blue">來源：{primaryExchange.name}</Badge>
        <Badge tone="gray">{scanMode === "all" ? "模式：全部 USDT 永續" : `核心清單：${coreWatchlist.join(" / ")}`}</Badge>
        {lastRun ? <Badge tone="green">上次分析：{lastRun}</Badge> : <Badge tone="amber">尚未執行</Badge>}
        <Badge tone="amber">
          <ShieldAlert size={13} className="mr-1" />
          分析用，不下單
        </Badge>
      </div>

      {isRunning || progress.total > 0 ? (
        <div className="mt-4 rounded-md border border-white/10 bg-black/20 p-3">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="text-slate-400">掃描進度</span>
            <span className="font-mono text-white">
              {progress.completed}/{progress.total} ({progressPercent}%)
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-gradient-to-r from-terminal-green to-terminal-cyan" style={{ width: `${progressPercent}%` }} />
          </div>
        </div>
      ) : null}

      {error ? <div className="mt-4 rounded-md border border-terminal-red/30 bg-terminal-red/10 p-3 text-sm text-rose-100">{error}</div> : null}

      {results.length > 0 ? (
        <>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Summary label="已分析幣種" value={String(results.length)} />
            <Summary label="高品質訊號" value={String(highQualityCount)} />
            <Summary label="可觀察" value={String(observableCount)} />
            <Summary label="高風險" value={String(highRiskCount)} />
          </div>
          <div className="mt-5 grid gap-3 xl:grid-cols-3">
            {results.map((result) => (
              <AnalysisCard key={result.symbol} result={result} />
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-white/10 bg-black/20 p-3">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-1 font-mono text-xl font-semibold text-white">{value}</p>
    </div>
  );
}

function AnalysisCard({ result }: { result: LiveAnalysisResult }) {
  return (
    <div className="rounded-lg border border-white/10 bg-black/20 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-base font-semibold text-white">{result.symbol}</p>
          <p className="mt-1 text-xs text-slate-500">
            {result.source} · {result.timeframe} · {result.dataTime}
          </p>
        </div>
        <Badge tone={result.direction === "Long" ? "green" : "red"}>{result.direction}</Badge>
      </div>

      <div className="mt-4">
        <ScoreBar score={result.score} compact />
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2 text-xs">
        <Metric label="進場" value={formatPrice(result.entry)} />
        <Metric label="止損" value={formatPrice(result.stopLoss)} />
        <Metric label="止盈" value={formatPrice(result.takeProfit)} />
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <Badge tone={result.status === "高品質訊號" ? "green" : result.status === "可觀察" ? "blue" : "gray"}>{result.status}</Badge>
        <Badge tone={result.riskLevel === "高" ? "amber" : "violet"}>風險：{result.riskLevel}</Badge>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
        <Metric label="EMA200" value={formatPrice(result.ema200)} />
        <Metric label="ATR" value={`${formatPrice(result.atr)} (${(result.atrPercent * 100).toFixed(2)}%)`} />
        <Metric label="前高" value={formatPrice(result.previousHigh)} />
        <Metric label="前低" value={formatPrice(result.previousLow)} />
      </div>

      <div className="mt-4 rounded-md border border-white/10 bg-white/[0.03] p-3">
        <p className="mb-2 text-xs font-semibold text-white">市場結構</p>
        <div className="grid gap-2 text-xs text-slate-300">
          <StatusRow label="趨勢" value={result.trendStatus} />
          <StatusRow label="結構" value={result.structureStatus} />
          <StatusRow label="流動性" value={result.liquidityStatus} />
          <StatusRow label="回踩區" value={result.zoneStatus} />
          <StatusRow label="成交量" value={`${result.volumeStatus} (${result.latestVolume.toFixed(2)} / 均量 ${result.averageVolume.toFixed(2)})`} />
        </div>
      </div>

      <div className="mt-4 rounded-md border border-white/10 bg-white/[0.03] p-3">
        <p className="mb-3 text-xs font-semibold text-white">評分拆解</p>
        <div className="space-y-2">
          {result.scoreBreakdown.map((condition) => (
            <ConditionRow key={condition.key} condition={condition} />
          ))}
        </div>
      </div>
    </div>
  );
}

function ConditionRow({ condition }: { condition: ScoreCondition }) {
  return (
    <div className="rounded-md border border-white/10 bg-black/20 p-2">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2">
          {condition.passed ? (
            <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-terminal-green" />
          ) : (
            <XCircle size={15} className="mt-0.5 shrink-0 text-terminal-red" />
          )}
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-200">{condition.label}</p>
            <p className="mt-1 text-xs leading-5 text-slate-500">{condition.detail}</p>
          </div>
        </div>
        <span className="shrink-0 font-mono text-xs text-white">
          {condition.points}/{condition.maxPoints}
        </span>
      </div>
    </div>
  );
}

function StatusRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="shrink-0 text-slate-500">{label}</span>
      <span className="text-right">{value}</span>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-white/10 bg-white/[0.03] p-2">
      <p className="text-slate-500">{label}</p>
      <p className="mt-1 truncate font-mono text-white">{value}</p>
    </div>
  );
}
