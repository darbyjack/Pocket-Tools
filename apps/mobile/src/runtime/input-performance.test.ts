import assert from "node:assert/strict";
import test from "node:test";

import {
  INPUT_PERFORMANCE_PRESENTATION_NOTICE,
  clearInputPerformanceSamples,
  getInputPerformanceSummaries,
  getRecentInputPerformanceSamples,
  measureFrameSchedulingDelayMs,
  measureInputToReactCommitMs,
  startInputPerformanceTrace,
  summarizeInputPerformance,
} from "./input-performance.ts";

test("records stage timings from input receipt through committed React output", async () => {
  clearInputPerformanceSamples();
  const trace = startInputPerformanceTrace();
  await new Promise((resolve) => setTimeout(resolve, 4));
  trace.markDebounce();
  trace.setSqliteMs(2.5);
  trace.setSqliteMs(1.5);
  trace.setQuickJsMs(3);
  trace.markRenderComplete();
  await new Promise((resolve) => setTimeout(resolve, 4));
  trace.commit();

  const [sample] = getRecentInputPerformanceSamples();
  assert.ok(sample);
  assert.ok(sample.inputToRenderMs >= sample.reactCommitMs);
  assert.equal(sample.sqliteMs, 4);
  assert.equal(sample.sqliteInvocations, 2);
  assert.equal(sample.quickJsMs, 3);
  assert.equal(sample.quickJsInvocations, 1);
  assert.equal(sample.reactCommits, 1);
  assert.ok(sample.debounceMs > 0);
  assert.ok(sample.reactCommitMs > 0);
});

test("keeps only the latest hundred recent timing samples", () => {
  clearInputPerformanceSamples();
  for (let i = 0; i < 105; i += 1) {
    const trace = startInputPerformanceTrace();
    trace.markDebounce();
    trace.markRenderComplete();
    trace.commit();
  }
  assert.equal(getRecentInputPerformanceSamples().length, 100);
});

test("summarizes latency trials with interpolated p50 and p95", () => {
  assert.deepEqual(summarizeInputPerformance([0, 10, 20, 30, 40]), {
    sampleCount: 5,
    p50Ms: 20,
    p95Ms: 38,
  });
  assert.deepEqual(summarizeInputPerformance([]), { sampleCount: 0, p50Ms: 0, p95Ms: 0 });
});

test("summarizes interpolated p50 and p95 over at least thirty samples", () => {
  const values = Array.from({ length: 40 }, (_, index) => index * 10);
  assert.deepEqual(summarizeInputPerformance(values), {
    sampleCount: 40,
    p50Ms: 195,
    p95Ms: 370.5,
  });
});

test("summarizes a single sample as its own p50 and p95", () => {
  assert.deepEqual(summarizeInputPerformance([42]), {
    sampleCount: 1,
    p50Ms: 42,
    p95Ms: 42,
  });
});

test("measure helpers clamp spans monotonically and reject non-finite input", () => {
  assert.equal(measureInputToReactCommitMs(100, 116), 16);
  assert.equal(measureInputToReactCommitMs(100, 100), 0);
  assert.equal(measureInputToReactCommitMs(100, 90), 0);
  assert.equal(measureInputToReactCommitMs(Number.NaN, 100), 0);
  assert.equal(measureInputToReactCommitMs(0, Number.NaN), 0);
  assert.equal(measureInputToReactCommitMs(0, Number.POSITIVE_INFINITY), 0);
  assert.equal(measureFrameSchedulingDelayMs(1000, 1016), 16);
  assert.equal(measureFrameSchedulingDelayMs(1000, 999), 0);
  assert.equal(measureFrameSchedulingDelayMs(0, Number.NaN), 0);
});

test("trace records input-to-commit and frame-scheduling delay separately", () => {
  clearInputPerformanceSamples();
  const trace = startInputPerformanceTrace(1000);
  trace.markFrameScheduled(1010);
  trace.markFrameCallback(1026);
  trace.markRenderComplete();
  trace.commit();

  const [sample] = getRecentInputPerformanceSamples();
  assert.ok(sample);
  assert.equal(sample.frameSchedulingDelayMs, 16);
  assert.equal(sample.inputToReactCommitMs, sample.inputToRenderMs);
  assert.ok(sample.inputToReactCommitMs >= 0);
  assert.ok(sample.reactCommitMs >= 0);
});

test("scheduleFrame measures a real rAF callback and fails soft without one", () => {
  clearInputPerformanceSamples();
  const holder = globalThis as Record<string, unknown>;
  const original = holder.requestAnimationFrame;
  try {
    holder.requestAnimationFrame = undefined;
    const unavailable = startInputPerformanceTrace();
    assert.equal(unavailable.scheduleFrame(), false);
    unavailable.commit();

    let frameCallback: (() => void) | null = null;
    holder.requestAnimationFrame = (callback: () => void) => {
      frameCallback = callback;
    };
    const scheduled = startInputPerformanceTrace();
    assert.equal(scheduled.scheduleFrame(), true);
    assert.ok(frameCallback !== null);
    (frameCallback as () => void)();
    scheduled.commit();
  } finally {
    holder.requestAnimationFrame = original;
  }

  const recorded = getRecentInputPerformanceSamples();
  assert.equal(recorded.length, 2);
  assert.equal(recorded[0]?.frameSchedulingDelayMs, null);
  const measured = recorded[1]?.frameSchedulingDelayMs;
  assert.ok(measured !== null && measured !== undefined && measured >= 0);
});

test("summaries keep input-to-commit and frame delay separate without claiming presentation", () => {
  clearInputPerformanceSamples();
  for (const delayMs of [10, 20]) {
    const trace = startInputPerformanceTrace();
    trace.markFrameScheduled(0);
    trace.markFrameCallback(delayMs);
    trace.commit();
  }
  const unmeasured = startInputPerformanceTrace();
  unmeasured.commit();

  const summaries = getInputPerformanceSummaries();
  assert.deepEqual(summaries.frameScheduling, {
    sampleCount: 2,
    p50Ms: 15,
    p95Ms: 19.5,
  });
  assert.equal(summaries.inputToReactCommit.sampleCount, 3);
  assert.equal(summaries.presentationObserved, false);
  assert.match(INPUT_PERFORMANCE_PRESENTATION_NOTICE, /not observed/);
});
