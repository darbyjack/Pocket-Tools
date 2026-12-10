import assert from "node:assert/strict";
import test from "node:test";

import { visibleActiveTimerAppIds } from "./active-timer-apps.ts";

test("exposes active timers only for installed tools", () => {
  assert.deepEqual(
    [...visibleActiveTimerAppIds(["tip", "removed", "diagnostic"], ["tip", "timer"])],
    ["tip"],
  );
});

test("does not mark tools without persisted timer rows as active", () => {
  assert.deepEqual([...visibleActiveTimerAppIds([], ["tip", "timer"])], []);
});
