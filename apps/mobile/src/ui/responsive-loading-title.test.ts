import assert from "node:assert/strict";
import test from "node:test";

import {
  TITLE_GLYPH_WIDTH_FACTOR,
  layoutTitleLines,
  responsiveLoadingTitleStyle,
} from "./responsive-loading-title.ts";

test("loading title wraps within its parent at large accessibility text sizes", () => {
  assert.equal(responsiveLoadingTitleStyle.alignSelf, "stretch");
  assert.equal(responsiveLoadingTitleStyle.flexShrink, 1);
  assert.equal(responsiveLoadingTitleStyle.minWidth, 0);
  assert.equal(responsiveLoadingTitleStyle.textAlign, "center");
});

function wordsOf(lines: readonly string[]): string[] {
  return lines.flatMap((line) => line.split(/\s+/u).filter((word) => word.length > 0));
}

test("long title at narrow width and large font scale wraps at word boundaries without losing words", () => {
  const title = "Household grocery budget for the whole month";
  const lines = layoutTitleLines(title, {
    availableWidthDp: 180,
    fontSizeDp: 30,
    fontScale: 3,
  });

  assert.ok(lines.length > 1, "title must wrap to multiple lines");
  // No word is split across lines and none is dropped or truncated.
  assert.deepEqual(wordsOf(lines), title.split(" "));
  for (const word of title.split(" ")) {
    assert.ok(
      lines.some((line) => line.split(" ").includes(word)),
      `word "${word}" must appear whole on one line`,
    );
  }
});

test("planned lines respect the conservative glyph-width capacity", () => {
  const fontSizeDp = 20;
  const fontScale = 2;
  const availableWidthDp = 250;
  const charactersPerLine = Math.floor(
    availableWidthDp / (fontSizeDp * fontScale * TITLE_GLYPH_WIDTH_FACTOR),
  );
  const lines = layoutTitleLines("Portfolio Balance Tracker", {
    availableWidthDp,
    fontSizeDp,
    fontScale,
  });

  // 10 characters per line at this geometry: no two words share a line.
  assert.equal(charactersPerLine, 10);
  assert.deepEqual(lines, ["Portfolio", "Balance", "Tracker"]);
});

test("a word longer than the line stays intact instead of being split mid-word", () => {
  const lines = layoutTitleLines("Supercalifragilistic day", {
    availableWidthDp: 100,
    fontSizeDp: 30,
    fontScale: 2,
  });

  assert.deepEqual(wordsOf(lines), ["Supercalifragilistic", "day"]);
  assert.ok(lines.includes("Supercalifragilistic"));
});

test("short titles stay on one line at default scale and wide screens", () => {
  assert.deepEqual(
    layoutTitleLines("Tip Splitter", { availableWidthDp: 360, fontSizeDp: 30, fontScale: 1 }),
    ["Tip Splitter"],
  );
});

test("irregular whitespace is normalized and empty titles produce no lines", () => {
  assert.deepEqual(
    layoutTitleLines("  Pocket   Tools  ", {
      availableWidthDp: 360,
      fontSizeDp: 28,
      fontScale: 1,
    }),
    ["Pocket Tools"],
  );
  assert.deepEqual(
    layoutTitleLines("   ", { availableWidthDp: 360, fontSizeDp: 28, fontScale: 1 }),
    [],
  );
});

test("non-positive font scale is treated as the default scale", () => {
  assert.deepEqual(
    layoutTitleLines("Pocket Tools", { availableWidthDp: 360, fontSizeDp: 28, fontScale: 0 }),
    ["Pocket Tools"],
  );
});
