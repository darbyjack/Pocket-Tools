export interface InputPerformanceSample {
  readonly inputToRenderMs: number;
  readonly debounceMs: number;
  readonly sqliteMs: number;
  readonly sqliteInvocations: number;
  readonly quickJsMs: number;
  readonly quickJsInvocations: number;
  readonly reactCommitMs: number;
  readonly reactCommits: number;
}

const MAX_SAMPLES = 100;
const samples: InputPerformanceSample[] = [];
let nextSampleId = 0;

export function inputPerformanceNow(): number {
  return globalThis.performance?.now?.() ?? Date.now();
}

export interface InputPerformanceTrace {
  readonly id: number;
  readonly startedAt: number;
  readonly markDebounce: () => void;
  readonly setSqliteMs: (duration: number) => void;
  readonly setQuickJsMs: (duration: number) => void;
  readonly markRenderComplete: () => void;
  readonly commit: () => void;
}

export interface InputPerformanceSummary {
  readonly sampleCount: number;
  readonly p50Ms: number;
  readonly p95Ms: number;
}

export function startInputPerformanceTrace(): InputPerformanceTrace {
  const id = ++nextSampleId;
  const startedAt = inputPerformanceNow();
  let debounceMs = 0;
  let sqliteMs = 0;
  let sqliteInvocations = 0;
  let quickJsMs = 0;
  let quickJsInvocations = 0;
  let renderCompletedAt = startedAt;

  return {
    id,
    startedAt,
    markDebounce: () => {
      debounceMs = inputPerformanceNow() - startedAt;
    },
    setSqliteMs: (duration) => {
      sqliteMs += duration;
      sqliteInvocations += 1;
    },
    setQuickJsMs: (duration) => {
      quickJsMs += duration;
      quickJsInvocations += 1;
    },
    markRenderComplete: () => {
      renderCompletedAt = inputPerformanceNow();
    },
    commit: () => {
      const committedAt = inputPerformanceNow();
      const sample: InputPerformanceSample = {
        inputToRenderMs: committedAt - startedAt,
        debounceMs,
        sqliteMs,
        sqliteInvocations,
        quickJsMs,
        quickJsInvocations,
        reactCommitMs: committedAt - renderCompletedAt,
        reactCommits: 1,
      };
      samples.push(sample);
      if (samples.length > MAX_SAMPLES) samples.shift();
      if (typeof __DEV__ !== "undefined" && __DEV__) {
        console.info(`[PocketToolsInputPerf] ${JSON.stringify({ id, ...sample })}`);
      }
    },
  };
}

export function getRecentInputPerformanceSamples(): readonly InputPerformanceSample[] {
  return samples.slice();
}

export function summarizeInputPerformance(values: readonly number[]): InputPerformanceSummary {
  if (values.length === 0) return { sampleCount: 0, p50Ms: 0, p95Ms: 0 };
  const sorted = [...values].sort((left, right) => left - right);
  const percentile = (fraction: number) => {
    const rank = fraction * (sorted.length - 1);
    const lower = Math.floor(rank);
    const upper = Math.ceil(rank);
    const lowerValue = sorted[lower] ?? 0;
    const upperValue = sorted[upper] ?? lowerValue;
    return lowerValue + (upperValue - lowerValue) * (rank - lower);
  };
  return {
    sampleCount: sorted.length,
    p50Ms: percentile(0.5),
    p95Ms: percentile(0.95),
  };
}

export function clearInputPerformanceSamples(): void {
  samples.length = 0;
}
