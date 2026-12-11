import type { TextStyle } from "react-native";

/**
 * Style contract for a title that must wrap at word boundaries instead of
 * being crushed or ellipsized mid-word at large Android font/display scales.
 * Paired with no `numberOfLines` limit at call sites, React Native performs
 * the actual word-boundary wrapping; `minWidth: 0` lets the title shrink
 * below its longest word's preferred size so flex parents wrap it whole-word
 * onto the next line rather than clipping it.
 */
export const responsiveLoadingTitleStyle = {
  alignSelf: "stretch",
  flexShrink: 1,
  minWidth: 0,
  textAlign: "center",
} as const satisfies Pick<TextStyle, "alignSelf" | "flexShrink" | "minWidth" | "textAlign">;

/**
 * Conservative average glyph width for bold title text, expressed as a
 * fraction of the (already font-scaled) font size. Deliberately on the wide
 * side: lines planned with this factor are at most as long as what the
 * platform would fit, so planned breaks never need to move mid-word.
 */
export const TITLE_GLYPH_WIDTH_FACTOR = 0.62;

export interface TitleLayoutInput {
  /** Width the title may occupy, in dp, excluding surrounding screen padding. */
  readonly availableWidthDp: number;
  /** Base font size of the title style, in dp (before font scaling). */
  readonly fontSizeDp: number;
  /** Platform font scale (1 = default); non-positive/non-finite values are treated as 1. */
  readonly fontScale: number;
}

/**
 * Plan explicit line breaks for a title using greedy word wrap.
 *
 * Words are never split and never dropped: every input word appears whole on
 * exactly one output line, so rejoining the lines reproduces the title word
 * sequence. A single word wider than the available width is placed intact on
 * its own line (the caller then relies on the platform to shrink-to-fit or
 * overflow that one word rather than break it mid-word). Titles are never
 * truncated by this planner.
 */
export function layoutTitleLines(title: string, input: TitleLayoutInput): string[] {
  const words = title
    .trim()
    .split(/\s+/u)
    .filter((word) => word.length > 0);
  if (words.length === 0) return [];

  const fontScale = Number.isFinite(input.fontScale) && input.fontScale > 0 ? input.fontScale : 1;
  const glyphWidthDp = Math.max(1, input.fontSizeDp * fontScale * TITLE_GLYPH_WIDTH_FACTOR);
  const availableWidthDp = Number.isFinite(input.availableWidthDp)
    ? Math.max(0, input.availableWidthDp)
    : 0;
  const charactersPerLine = Math.max(1, Math.floor(availableWidthDp / glyphWidthDp));

  const lines: string[] = [];
  let currentLine = "";
  for (const word of words) {
    if (currentLine.length === 0) {
      currentLine = word;
    } else if (currentLine.length + 1 + word.length <= charactersPerLine) {
      currentLine = `${currentLine} ${word}`;
    } else {
      lines.push(currentLine);
      currentLine = word;
    }
  }
  if (currentLine.length > 0) lines.push(currentLine);
  return lines;
}
