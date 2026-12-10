import assert from "node:assert/strict";
import test from "node:test";

import { manifestIconName } from "./manifest-icons.ts";

test("maps known manifest icons to the shared icon set", () => {
  assert.equal(manifestIconName("calculator"), "calculator");
  assert.equal(manifestIconName("timer"), "timer");
});

test("uses the generic fallback for missing and unrecognized manifest icons", () => {
  assert.equal(manifestIconName(undefined), "grid");
  assert.equal(manifestIconName("made-up-icon"), "grid");
});
