import assert from "node:assert/strict";
import test from "node:test";

import { decideKeyboardResultsPlacement } from "./keyboard-results-visibility.ts";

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
