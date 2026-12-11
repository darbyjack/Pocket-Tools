import assert from "node:assert/strict";
import test from "node:test";

import {
  clearInputPerformanceSamples,
  getRecentInputPerformanceSamples,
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
