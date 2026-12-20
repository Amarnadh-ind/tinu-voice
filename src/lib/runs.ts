import type { LatencyRun } from "./engines/types";

const KEY = "tinu.latency-runs.v1";

export function loadRuns(): LatencyRun[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as LatencyRun[]) : [];
  } catch {
    return [];
  }
}

export function saveRuns(runs: LatencyRun[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(runs.slice(-300)));
  } catch {
    /* storage full or blocked: runs still live in memory for this visit */
  }
}

export type SetupKey = "pipeline" | "realtime-default" | "realtime-500" | "realtime-300";

export const SETUPS: { key: SetupKey; label: string; detail: string }[] = [
  { key: "pipeline", label: "Pipeline", detail: "Browser speech-to-text, then Gemini Flash, then browser voice" },
  { key: "realtime-default", label: "Realtime", detail: "Gemini Live, default end-of-speech wait" },
  { key: "realtime-500", label: "Realtime, 500 ms", detail: "Gemini Live, shorter end-of-speech wait" },
  { key: "realtime-300", label: "Realtime, 300 ms", detail: "Gemini Live, shortest end-of-speech wait" },
];

export function setupOf(run: LatencyRun): SetupKey {
  if (run.mode === "pipeline") return "pipeline";
  return `realtime-${run.vad ?? "default"}` as SetupKey;
}

export function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return NaN;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export interface SetupStats {
  key: SetupKey;
  n: number;
  median: number;
  p90: number;
  values: LatencyRun[];
  sttMedian?: number;
  modelMedian?: number;
  ttsMedian?: number;
}

export function statsBySetup(runs: LatencyRun[]): SetupStats[] {
  return SETUPS.map(({ key }) => {
    const values = runs.filter((r) => setupOf(r) === key);
    const sorted = values.map((r) => r.ms).sort((a, b) => a - b);
    const part = (f: keyof LatencyRun) => {
      const xs = values.map((r) => r[f]).filter((x): x is number => typeof x === "number").sort((a, b) => a - b);
      return xs.length ? quantile(xs, 0.5) : undefined;
    };
    return {
      key,
      n: values.length,
      median: quantile(sorted, 0.5),
      p90: quantile(sorted, 0.9),
      values,
      sttMedian: part("sttMs"),
      modelMedian: part("modelMs"),
      ttsMedian: part("ttsMs"),
    };
  }).filter((s) => s.n > 0);
}

export function runsToCsv(runs: LatencyRun[]): string {
  const head = "time,setup,total_ms,stt_ms,model_ms,tts_ms,scenario,network";
  const rows = runs.map((r) =>
    [r.at, setupOf(r), Math.round(r.ms), r.sttMs ?? "", r.modelMs ?? "", r.ttsMs ?? "", r.scenario, r.network ?? ""].join(","),
  );
  return [head, ...rows].join("\n");
}
