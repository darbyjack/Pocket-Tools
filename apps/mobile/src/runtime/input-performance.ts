/**
 * Input-performance recording with three deliberately separate metrics:
 *
 * (a) Input-to-React-commit latency: caller-supplied input timestamp to the
 *     moment committed React output is observed (see
 *     measureInputToReactCommitMs). This is `inputToReactCommitMs` on each
 *     sample, aliased by the legacy `inputToRenderMs` field.
 * (b) Frame-scheduling delay: time from scheduling a frame to its
 *     requestAnimationFrame callback (see measureFrameSchedulingDelayMs).
 *     Recorded as `frameSchedulingDelayMs`; null when no frame was measured.
 * (c) Neither metric is pixel presentation. Compositor output, vsync
 *     scanout, and actual pixels on screen are never observed or claimed
 *     by this module (see INPUT_PERFORMANCE_PRESENTATION_NOTICE).
 */
export interface InputPerformanceSample {
  readonly inputToRenderMs: number;
  /** (a) Input event timestamp to React commit, clamped monotonic. */
  readonly inputToReactCommitMs: number;
  /** (b) Frame schedule time to rAF callback; null when unmeasured.
   * Mutable because the rAF callback fires after the commit-time push. */
  frameSchedulingDelayMs: number | null;
  readonly debounceMs: number;
  readonly sqliteMs: number;
  readonly sqliteInvocations: number;
  readonly quickJsMs: number;
  readonly quickJsInvocations: number;
  readonly reactCommitMs: number;
  readonly reactCommits: number;
}

export const INPUT_PERFORMANCE_PRESENTATION_NOTICE =
  "Input-performance metrics cover input receipt, React commit, and frame-callback scheduling only; pixel presentation (compositor output / scanout) is not observed or claimed." as const;

const MAX_SAMPLES = 100;
const samples: InputPerformanceSample[] = [];
let nextSampleId = 0;

export function inputPerformanceNow(): number {
  return globalThis.performance?.now?.() ?? Date.now();
}

/** Monotonic span clamp: non-finite endpoints and clock skew resolve to 0. */
function clampSpanMs(startMs: number, endMs: number): number {
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return 0;
  return Math.max(0, endMs - startMs);
}

function clampDurationMs(durationMs: number): number {
  if (!Number.isFinite(durationMs)) return 0;
  return Math.max(0, durationMs);
}

/**
 * (a) Milliseconds from a caller-supplied input timestamp to the React
 * commit timestamp. Never negative; non-finite input resolves to 0.
 */
export function measureInputToReactCommitMs(inputAtMs: number, committedAtMs: number): number {
  return clampSpanMs(inputAtMs, committedAtMs);
}

/**
 * (b) Milliseconds from frame scheduling to its rAF callback. This is a
 * scheduling delay only and must not be read as pixel presentation time.
 */
export function measureFrameSchedulingDelayMs(
  scheduledAtMs: number,
  frameCallbackAtMs: number,
): number {
  return clampSpanMs(scheduledAtMs, frameCallbackAtMs);
}

export interface InputPerformanceTrace {
  readonly id: number;
  readonly startedAt: number;
  readonly markDebounce: () => void;
  readonly setSqliteMs: (duration: number) => void;
  readonly setQuickJsMs: (duration: number) => void;
  readonly markRenderComplete: () => void;
  /** Records when a frame was scheduled (defaults to now). */
  readonly markFrameScheduled: (atMs?: number) => void;
  /** Records when the scheduled frame's callback ran (defaults to now). */
  readonly markFrameCallback: (atMs?: number) => void;
  /** Schedules a real rAF callback; false when rAF is unavailable. */
  readonly scheduleFrame: () => boolean;
  readonly commit: () => void;
}

export interface InputPerformanceSummary {
  readonly sampleCount: number;
  readonly p50Ms: number;
  readonly p95Ms: number;
}

export interface InputPerformanceSummaries {
  readonly inputToReactCommit: InputPerformanceSummary;
  readonly frameScheduling: InputPerformanceSummary;
  /** Always false: this module never observes pixel presentation. */
  readonly presentationObserved: false;
}

/**
 * Starts a trace. `inputAtMs` may supply the originating input event's
 * timestamp (metric (a)); it defaults to the current time, preserving the
 * Phase 3 calling convention.
 */
export function startInputPerformanceTrace(inputAtMs?: number): InputPerformanceTrace {
  const id = ++nextSampleId;
  const startedAt = inputAtMs ?? inputPerformanceNow();
  let debounceMs = 0;
  let sqliteMs = 0;
  let sqliteInvocations = 0;
  let quickJsMs = 0;
  let quickJsInvocations = 0;
  let renderCompletedAt = startedAt;
  let frameScheduledAt: number | null = null;
  let frameSchedulingDelayMs: number | null = null;
  // The sample is pushed at commit time (the honest React-commit timestamp),
  // but the rAF callback necessarily fires later. Keep a live reference so
  // the callback can fill frameSchedulingDelayMs in afterwards; summaries
  // read samples through this reference. The __DEV__ log at commit may
  // therefore show frameSchedulingDelayMs: null for that sample.
  let committedSample: InputPerformanceSample | null = null;

  const markFrameScheduled = (atMs: number = inputPerformanceNow()) => {
    frameScheduledAt = atMs;
    frameSchedulingDelayMs = null;
  };
  const markFrameCallback = (atMs: number = inputPerformanceNow()) => {
    if (frameScheduledAt !== null) {
      frameSchedulingDelayMs = measureFrameSchedulingDelayMs(frameScheduledAt, atMs);
      if (committedSample !== null) {
        committedSample.frameSchedulingDelayMs = frameSchedulingDelayMs;
      }
    }
  };

  return {
    id,
    startedAt,
    markDebounce: () => {
      debounceMs = clampSpanMs(startedAt, inputPerformanceNow());
    },
    setSqliteMs: (duration) => {
      sqliteMs += clampDurationMs(duration);
      sqliteInvocations += 1;
    },
    setQuickJsMs: (duration) => {
      quickJsMs += clampDurationMs(duration);
      quickJsInvocations += 1;
    },
    markRenderComplete: () => {
      renderCompletedAt = inputPerformanceNow();
    },
    markFrameScheduled,
    markFrameCallback,
    scheduleFrame: () => {
      const requestFrame = (globalThis as { readonly requestAnimationFrame?: unknown })
        .requestAnimationFrame;
      if (typeof requestFrame !== "function") return false;
      markFrameScheduled();
      (requestFrame as (callback: () => void) => void)(() => {
        markFrameCallback();
      });
      return true;
    },
    commit: () => {
      const committedAt = inputPerformanceNow();
      const inputToReactCommitMs = measureInputToReactCommitMs(startedAt, committedAt);
      const sample: InputPerformanceSample = {
        inputToRenderMs: inputToReactCommitMs,
        inputToReactCommitMs,
        frameSchedulingDelayMs,
        debounceMs,
        sqliteMs,
        sqliteInvocations,
        quickJsMs,
        quickJsInvocations,
        reactCommitMs: measureInputToReactCommitMs(renderCompletedAt, committedAt),
        reactCommits: 1,
      };
      committedSample = sample;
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

/**
 * Separately summarises metrics (a) and (b) over recent samples. Frame
 * samples that were never measured (null) are excluded rather than treated
 * as zero. Presentation is explicitly not observed.
 */
export function getInputPerformanceSummaries(): InputPerformanceSummaries {
  const frameDelays = samples
    .map((sample) => sample.frameSchedulingDelayMs)
    .filter((value): value is number => value !== null);
  return {
    inputToReactCommit: summarizeInputPerformance(
      samples.map((sample) => sample.inputToReactCommitMs),
    ),
    frameScheduling: summarizeInputPerformance(frameDelays),
    presentationObserved: false,
  };
}

export function clearInputPerformanceSamples(): void {
  samples.length = 0;
}
