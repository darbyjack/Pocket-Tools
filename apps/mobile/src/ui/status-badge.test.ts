import assert from "node:assert/strict";
import test from "node:test";

import { palettes } from "./theme.ts";
import { NOTIFICATION_STATUS_PALETTE, contrastRatio, statusBadgePalette } from "./status-badge.ts";

test("notification status badge colors meet WCAG AA text contrast", () => {
  for (const [tone, pair] of Object.entries(NOTIFICATION_STATUS_PALETTE)) {
    assert.ok(
      contrastRatio(pair.text, pair.background) >= 4.5,
      `${tone} status contrast must be at least 4.5:1`,
    );
  }
});

test("light and dark semantic badge palettes retain WCAG AA text contrast", () => {
  for (const palette of [palettes.light, palettes.dark]) {
    for (const [tone, pair] of Object.entries(statusBadgePalette(palette))) {
      assert.ok(
        contrastRatio(pair.text, pair.background) >= 4.5,
        `${tone} ${palette === palettes.light ? "light" : "dark"} status contrast must be at least 4.5:1`,
      );
    }
  }
});

test("light and dark button and body text pairs retain WCAG AA contrast", () => {
  for (const palette of [palettes.light, palettes.dark]) {
    for (const [foreground, background] of [
      [palette.text, palette.background],
      [palette.textMuted, palette.surface],
      [palette.onBrand, palette.brand],
      [palette.onBrand, palette.danger],
    ]) {
      assert.ok(
        contrastRatio(foreground!, background!) >= 4.5,
        `${foreground} on ${background} must meet 4.5:1`,
      );
    }
  }
});

test("contrast ratio follows WCAG relative luminance", () => {
  assert.equal(contrastRatio("#000000", "#ffffff"), 21);
  assert.ok(contrastRatio("#777777", "#ffffff") < 4.5);
});
