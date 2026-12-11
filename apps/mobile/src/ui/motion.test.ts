import assert from "node:assert/strict";
import test from "node:test";

import {
  MOTION_DURATIONS,
  MOTION_EASINGS,
  MOTION_MAX_DURATION_MS,
  easeInOutCubic,
  easeOutCubic,
  entranceStartProgress,
  motionDuration,
} from "./motion.ts";

test("motion duration tokens stay within the restrained 120-200ms range", () => {
  for (const [token, duration] of Object.entries(MOTION_DURATIONS)) {
    assert.ok(duration >= 120, `${token} below minimum`);
    assert.ok(duration <= 200, `${token} above maximum`);
  }
  assert.equal(MOTION_MAX_DURATION_MS, 200);
});

test("motionDuration passes supported durations through when motion is allowed", () => {
  assert.equal(motionDuration(MOTION_DURATIONS.press, false), 120);
  assert.equal(motionDuration(MOTION_DURATIONS.standard, false), 160);
  assert.equal(motionDuration(MOTION_DURATIONS.entrance, false), 200);
});

test("motionDuration resolves to zero when reduced motion is on", () => {
  assert.equal(motionDuration(MOTION_DURATIONS.press, true), 0);
  assert.equal(motionDuration(MOTION_DURATIONS.entrance, true), 0);
  assert.equal(motionDuration(160, true), 0);
});

test("motionDuration clamps long durations and rejects invalid bases", () => {
  assert.equal(motionDuration(500, false), MOTION_MAX_DURATION_MS);
  assert.equal(motionDuration(201, false), 200);
  assert.equal(motionDuration(0, false), 0);
  assert.equal(motionDuration(-40, false), 0);
  assert.equal(motionDuration(Number.NaN, false), 0);
  assert.equal(motionDuration(Number.POSITIVE_INFINITY, false), 0);
});

test("entrance starts hidden only when motion is allowed", () => {
  assert.equal(entranceStartProgress(true), 1);
  assert.equal(entranceStartProgress(false), 0);
});

test("easings are monotonic, bounded, and clamp out-of-range input", () => {
  for (const easing of [easeOutCubic, easeInOutCubic]) {
    assert.equal(easing(0), 0);
    assert.equal(easing(1), 1);
    assert.equal(easing(-1), 0);
    assert.equal(easing(2), 1);
    assert.equal(easing(Number.NaN), 0);
    let previous = 0;
    for (let step = 1; step <= 20; step += 1) {
      const value = easing(step / 20);
      assert.ok(value >= previous, "easing must be monotonic non-decreasing");
      assert.ok(value >= 0 && value <= 1, "easing must stay within 0-1");
      previous = value;
    }
  }
  assert.equal(easeOutCubic(0.5), 0.875);
  assert.equal(MOTION_EASINGS.out, easeOutCubic);
  assert.equal(MOTION_EASINGS.inOut, easeInOutCubic);
});
