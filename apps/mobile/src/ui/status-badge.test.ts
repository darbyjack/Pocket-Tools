import assert from "node:assert/strict";
import test from "node:test";

import { NOTIFICATION_STATUS_PALETTE, contrastRatio } from "./status-badge.ts";

test("notification status badge colors meet WCAG AA text contrast", () => {
  for (const [tone, pair] of Object.entries(NOTIFICATION_STATUS_PALETTE)) {
    assert.ok(
      contrastRatio(pair.text, pair.background) >= 4.5,
      `${tone} status contrast must be at least 4.5:1`,
    );
  }
});

test("contrast ratio follows WCAG relative luminance", () => {
  assert.equal(contrastRatio("#000000", "#ffffff"), 21);
  assert.ok(contrastRatio("#777777", "#ffffff") < 4.5);
});
