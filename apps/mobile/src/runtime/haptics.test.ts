import assert from "node:assert/strict";
import test from "node:test";

import { hapticPatternFor, triggerHaptic, type HapticEvent } from "./haptics.ts";

const EVENTS: readonly HapticEvent[] = [
  "stepper",
  "timerStart",
  "timerComplete",
  "timerCancel",
  "pin",
  "destructiveConfirm",
  "selection",
];

test("every haptic event maps to a short non-empty pattern", () => {
  for (const event of EVENTS) {
    const pattern = hapticPatternFor(event);
    assert.ok(pattern.length >= 2, `${event} pattern must include a pulse`);
    let totalMs = 0;
    for (const segment of pattern) {
      assert.ok(Number.isFinite(segment) && segment >= 0, `${event} segment`);
      totalMs += segment;
    }
    assert.ok(totalMs <= 100, `${event} total ${totalMs}ms exceeds 100ms`);
    const pulses = pattern.filter((_, index) => index % 2 === 1);
    for (const pulse of pulses) {
      assert.ok(pulse <= 100, `${event} pulse ${pulse}ms exceeds 100ms`);
    }
  }
});

test("distinct events keep distinct tactile signatures", () => {
  assert.notDeepEqual(hapticPatternFor("stepper"), hapticPatternFor("selection"));
  assert.notDeepEqual(hapticPatternFor("pin"), hapticPatternFor("stepper"));
  assert.notDeepEqual(hapticPatternFor("timerComplete"), hapticPatternFor("timerCancel"));
  assert.ok(
    hapticPatternFor("destructiveConfirm").reduce((sum, ms) => sum + ms, 0) >
      hapticPatternFor("stepper").reduce((sum, ms) => sum + ms, 0),
  );
});

test("triggerHaptic dispatches the mapped pattern through the injected vibrate", () => {
  const received: number[][] = [];
  const result = triggerHaptic("pin", (pattern) => {
    received.push([...pattern]);
  });
  assert.equal(result, true);
  assert.deepEqual(received, [[...hapticPatternFor("pin")]]);
});

test("triggerHaptic swallows vibrate failures and reports false", () => {
  const result = triggerHaptic("stepper", () => {
    throw new Error("Vibration unavailable");
  });
  assert.equal(result, false);
});

test("triggerHaptic no-ops for unknown events without calling vibrate", () => {
  let calls = 0;
  const unknown = "unknown-event" as HapticEvent;
  const result = triggerHaptic(unknown, () => {
    calls += 1;
  });
  assert.equal(result, false);
  assert.equal(calls, 0);
  assert.deepEqual(hapticPatternFor(unknown), []);
});

test("triggerHaptic default binding fails soft outside the app shell", () => {
  // Plain Node has no react-native Vibration; the default binding must
  // degrade to false instead of throwing.
  assert.equal(triggerHaptic("selection"), false);
});
