import assert from "node:assert/strict";
import test from "node:test";

import { runnerBackButtonLabels } from "./runner-navigation.ts";

test("runner Back label returns to its root label after stepping back to the first screen", () => {
  assert.deepEqual(runnerBackButtonLabels(true), {
    visible: "Previous",
    accessibility: "Back to previous tool screen",
  });
  assert.deepEqual(runnerBackButtonLabels(false), {
    visible: "Back",
    accessibility: "Back to tools",
  });
});
