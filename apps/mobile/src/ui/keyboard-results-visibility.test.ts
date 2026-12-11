import assert from "node:assert/strict";
import test from "node:test";

import {
  decideKeyboardResultsPlacement,
  isInlineRangeVisible,
} from "./keyboard-results-visibility.ts";

test("renders no results when the keyboard is closed, even with results and docking enabled", () => {
  assert.deepEqual(
    decideKeyboardResultsPlacement({
      keyboardVisible: false,
      resultCount: 3,
      dockEnabled: true,
      windowHeightDp: 800,
    }),
    { placement: "none" },
  );
});

test("renders no results when the result set is empty, even with the keyboard open", () => {
  assert.deepEqual(
    decideKeyboardResultsPlacement({
      keyboardVisible: true,
      resultCount: 0,
      dockEnabled: true,
      windowHeightDp: 800,
    }),
    { placement: "none" },
  );
  assert.deepEqual(
    decideKeyboardResultsPlacement({
      keyboardVisible: true,
      resultCount: 0,
      dockEnabled: false,
      windowHeightDp: 800,
    }),
    { placement: "none" },
  );
});

test("keeps results inline at the top of the page when docking is not enabled", () => {
  assert.deepEqual(
    decideKeyboardResultsPlacement({
      keyboardVisible: true,
      resultCount: 2,
      dockEnabled: false,
      windowHeightDp: 800,
    }),
    { placement: "inline" },
  );
});

test("docks results above the keyboard without a height cap for a short result set", () => {
  assert.deepEqual(
    decideKeyboardResultsPlacement({
      keyboardVisible: true,
      resultCount: 4,
      dockEnabled: true,
      windowHeightDp: 800,
    }),
    { placement: "docked" },
  );
});

test("caps the docked strip height for long result sets", () => {
  assert.deepEqual(
    decideKeyboardResultsPlacement({
      keyboardVisible: true,
      resultCount: 5,
      dockEnabled: true,
      windowHeightDp: 800,
    }),
    { placement: "docked", maxHeightDp: 240 },
  );
  assert.deepEqual(
    decideKeyboardResultsPlacement({
      keyboardVisible: true,
      resultCount: 9,
      dockEnabled: true,
      windowHeightDp: 400,
    }),
    { placement: "docked", maxHeightDp: 140 },
  );
});

test("clamps the docked strip height to sane bounds on very short or tall windows", () => {
  assert.deepEqual(
    decideKeyboardResultsPlacement({
      keyboardVisible: true,
      resultCount: 6,
      dockEnabled: true,
      windowHeightDp: 200,
    }),
    { placement: "docked", maxHeightDp: 120 },
  );
  assert.deepEqual(
    decideKeyboardResultsPlacement({
      keyboardVisible: true,
      resultCount: 6,
      dockEnabled: true,
      windowHeightDp: 2000,
    }),
    { placement: "docked", maxHeightDp: 240 },
  );
});

test("falls back to the default docked strip height when the window height is unknown", () => {
  assert.deepEqual(
    decideKeyboardResultsPlacement({
      keyboardVisible: true,
      resultCount: 6,
      dockEnabled: true,
    }),
    { placement: "docked", maxHeightDp: 180 },
  );
  assert.deepEqual(
    decideKeyboardResultsPlacement({
      keyboardVisible: true,
      resultCount: 6,
      dockEnabled: true,
      windowHeightDp: 0,
    }),
    { placement: "docked", maxHeightDp: 180 },
  );
});

test("renders nothing when inline results are already inside the viewport", () => {
  assert.deepEqual(
    decideKeyboardResultsPlacement({
      keyboardVisible: true,
      resultCount: 2,
      dockEnabled: true,
      windowHeightDp: 800,
      inlineResultsVisible: true,
    }),
    { placement: "none" },
  );
  // Long result sets do not dock either when the metrics are on screen.
  assert.deepEqual(
    decideKeyboardResultsPlacement({
      keyboardVisible: true,
      resultCount: 9,
      dockEnabled: true,
      windowHeightDp: 800,
      inlineResultsVisible: true,
    }),
    { placement: "none" },
  );
});

test("docks when inline results are outside the viewport or visibility is unknown", () => {
  assert.deepEqual(
    decideKeyboardResultsPlacement({
      keyboardVisible: true,
      resultCount: 2,
      dockEnabled: true,
      windowHeightDp: 800,
      inlineResultsVisible: false,
    }),
    { placement: "docked" },
  );
  // (omitted field = unknown visibility)
  assert.deepEqual(
    decideKeyboardResultsPlacement({
      keyboardVisible: true,
      resultCount: 2,
      dockEnabled: true,
      windowHeightDp: 800,
    }),
    { placement: "docked" },
  );
});

test("keeps results inline for non-docking hosts even when metrics are visible", () => {
  assert.deepEqual(
    decideKeyboardResultsPlacement({
      keyboardVisible: true,
      resultCount: 2,
      dockEnabled: false,
      windowHeightDp: 800,
      inlineResultsVisible: true,
    }),
    { placement: "inline" },
  );
});

test("isInlineRangeVisible requires a majority of the range to be visible", () => {
  const base = { rangeTopDp: 500, rangeHeightDp: 100, viewportHeightDp: 400 };
  // Fully below the fold.
  assert.equal(isInlineRangeVisible({ ...base, scrollOffsetY: 0 }), false);
  // Fully above the viewport after scrolling past.
  assert.equal(isInlineRangeVisible({ ...base, scrollOffsetY: 700 }), false);
  // Majority obscured at the bottom edge (40 of 100 visible) -> dock.
  assert.equal(isInlineRangeVisible({ ...base, scrollOffsetY: 140 }), false);
  // Exactly half visible at either edge counts as visible.
  assert.equal(isInlineRangeVisible({ ...base, scrollOffsetY: 150 }), true);
  assert.equal(isInlineRangeVisible({ ...base, scrollOffsetY: 550 }), true);
  // Fully inside.
  assert.equal(isInlineRangeVisible({ ...base, scrollOffsetY: 300 }), true);
  assert.equal(isInlineRangeVisible({ ...base, scrollOffsetY: 200 }), true);
  // Exact boundary contact has zero overlap.
  assert.equal(isInlineRangeVisible({ ...base, scrollOffsetY: 600 }), false);
  assert.equal(isInlineRangeVisible({ ...base, scrollOffsetY: 100 }), false);
});

test("isInlineRangeVisible returns undefined for missing or degenerate inputs", () => {
  assert.equal(isInlineRangeVisible({ rangeTopDp: 0, rangeHeightDp: 100 }), undefined);
  assert.equal(
    isInlineRangeVisible({
      rangeTopDp: 0,
      rangeHeightDp: 0,
      scrollOffsetY: 0,
      viewportHeightDp: 400,
    }),
    undefined,
  );
  assert.equal(
    isInlineRangeVisible({
      rangeTopDp: 0,
      rangeHeightDp: 100,
      scrollOffsetY: 0,
      viewportHeightDp: 0,
    }),
    undefined,
  );
  assert.equal(
    isInlineRangeVisible({
      rangeTopDp: Number.NaN,
      rangeHeightDp: 100,
      scrollOffsetY: 0,
      viewportHeightDp: 400,
    }),
    undefined,
  );
});
