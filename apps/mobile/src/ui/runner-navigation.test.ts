import assert from "node:assert/strict";
import test from "node:test";

import { runnerBackButtonLabels } from "./runner-navigation.ts";

test("runner Back label returns to its root label after stepping back to the first screen", () => {
  assert.deepEqual(runnerBackButtonLabels(true), {
    visible: "Previous",
    accessibility: "Previous: back to previous tool screen",
  });
  assert.deepEqual(runnerBackButtonLabels(false), {
    visible: "Back",
    accessibility: "Back to tools",
  });
});

test("accessible names contain the visible label for voice control", () => {
  for (const canGoBack of [true, false]) {
    const labels = runnerBackButtonLabels(canGoBack);
    assert.ok(
      labels.accessibility.includes(labels.visible),
      `"${labels.accessibility}" must contain visible label "${labels.visible}"`,
    );
  }
});
