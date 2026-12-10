import assert from "node:assert/strict";
import test from "node:test";

import { appendScreenHistory, popScreenHistory, type ScreenLocation } from "./screen-history.ts";

const home: ScreenLocation = { screen: "home", input: undefined };
const detail: ScreenLocation = { screen: "detail", input: { recordId: "record-7" } };

test("records the current screen before a successful navigation", () => {
  assert.deepEqual(appendScreenHistory([], home), [home]);
});

test("returns the previous screen and leaves the remaining history", () => {
  assert.deepEqual(popScreenHistory([home, detail]), {
    location: detail,
    history: [home],
  });
});

test("does not invent a previous screen when history is empty", () => {
  assert.equal(popScreenHistory([]), null);
});
