import assert from "node:assert/strict";
import test from "node:test";

import { responsiveLoadingTitleStyle } from "./responsive-loading-title.ts";

test("loading title wraps within its parent at large accessibility text sizes", () => {
  assert.equal(responsiveLoadingTitleStyle.alignSelf, "stretch");
  assert.equal(responsiveLoadingTitleStyle.flexShrink, 1);
  assert.equal(responsiveLoadingTitleStyle.textAlign, "center");
});
