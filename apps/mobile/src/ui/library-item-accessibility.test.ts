import assert from "node:assert/strict";
import test from "node:test";

import { libraryItemAccessibilityLabel } from "./library-item-accessibility.ts";

test("announces an active timer with the tool's accessible name", () => {
  assert.equal(
    libraryItemAccessibilityLabel("Bathroom Pay", "Track paid time", true),
    "Bathroom Pay, Track paid time, timer running. Open tool.",
  );
});

test("trims the tool name and ignores a whitespace-only description", () => {
  assert.equal(
    libraryItemAccessibilityLabel("  Tip Splitter  ", "   ", false),
    "Tip Splitter. Open tool.",
  );
});

test("does not announce timer status when the host has no active timer", () => {
  assert.equal(
    libraryItemAccessibilityLabel("Tip Splitter", undefined, false),
    "Tip Splitter. Open tool.",
  );
});
