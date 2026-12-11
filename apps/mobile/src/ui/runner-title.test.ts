import assert from "node:assert/strict";
import test from "node:test";

import { shouldShowRunnerTitle } from "./runner-title.ts";

test("omits the app toolbar title when the page already names the app", () => {
  assert.equal(shouldShowRunnerTitle("Tip Splitter", "Tip Splitter"), false);
});

test("ignores surrounding whitespace when comparing titles", () => {
  assert.equal(shouldShowRunnerTitle("Tip Splitter", "  Tip Splitter  "), false);
  assert.equal(shouldShowRunnerTitle("  Tip Splitter  ", "Tip Splitter"), false);
});

test("keeps the app title when the page is a distinct sub-screen", () => {
  assert.equal(shouldShowRunnerTitle("Tip Splitter", "History"), true);
});

test("keeps the app title while the page title is unavailable", () => {
  assert.equal(shouldShowRunnerTitle("Tip Splitter", null), true);
});
