/** One formatted live-result tile shown while the soft keyboard is open. */
export interface KeyboardResultItem {
  readonly label: string;
  readonly formattedValue: string;
}

/** Live results docked above the soft keyboard, outside the scroll content. */
export interface DockedKeyboardResults {
  readonly items: readonly KeyboardResultItem[];
  /** Caps the docked strip height; long result sets scroll within the strip. */
  readonly maxHeightDp?: number;
}

export type KeyboardResultsPlacement = "none" | "inline" | "docked";

/** Layout of the top-level container holding the first live metric, in dp. */
export interface InlineResultsLayout {
  /** Top edge relative to the renderer's panel root, in content coordinates. */
  readonly topDp: number;
  readonly heightDp: number;
}

export interface KeyboardResultsPlacementInput {
  readonly keyboardVisible: boolean;
  readonly resultCount: number;
  readonly dockEnabled: boolean;
  readonly windowHeightDp?: number;
  /**
   * Whether the inline results are (at least partially) inside the visible
   * viewport. `undefined` means unknown (no measurement yet, or a host
   * that does not measure); unknown keeps the docked behaviour so results
   * are never hidden for lack of data.
   */
  readonly inlineResultsVisible?: boolean | undefined;
}

/**
 * Majority-visible viewport test in content coordinates (dp): the range
 * [rangeTopDp, rangeTopDp + rangeHeightDp) counts as visible when at
 * least half of its height overlaps the scrolled viewport
 * [scrollOffsetY, scrollOffsetY + viewportHeightDp). A strict
 * full-containment rule would dock for sub-pixel padding/leading
 * overflow even when every glyph is readable; any-overlap would miss
 * a mostly-hidden results block. Returns `undefined` when any input is
 * missing or degenerate, so callers fall back to treating visibility
 * as unknown.
 */
export function isInlineRangeVisible(input: {
  readonly rangeTopDp: number;
  readonly rangeHeightDp: number;
  readonly scrollOffsetY?: number | undefined;
  readonly viewportHeightDp?: number | undefined;
}): boolean | undefined {
  const { rangeTopDp, rangeHeightDp, scrollOffsetY, viewportHeightDp } = input;
  if (
    !Number.isFinite(rangeTopDp) ||
    !Number.isFinite(rangeHeightDp) ||
    rangeHeightDp <= 0 ||
    scrollOffsetY === undefined ||
    viewportHeightDp === undefined ||
    !Number.isFinite(scrollOffsetY) ||
    !Number.isFinite(viewportHeightDp) ||
    viewportHeightDp <= 0
  ) {
    return undefined;
  }
  const rangeBottomDp = rangeTopDp + rangeHeightDp;
  const viewportBottomDp = scrollOffsetY + viewportHeightDp;
  const overlapDp = Math.min(rangeBottomDp, viewportBottomDp) - Math.max(rangeTopDp, scrollOffsetY);
  return overlapDp >= rangeHeightDp / 2;
}

export interface KeyboardResultsPlacementDecision {
  readonly placement: KeyboardResultsPlacement;
  readonly maxHeightDp?: number;
}

/** At or above this many tiles the docked strip is capped and scrolls internally. */
const CAPPED_RESULT_COUNT = 5;
const MIN_DOCK_HEIGHT_DP = 120;
const MAX_DOCK_HEIGHT_DP = 240;
const DEFAULT_DOCK_HEIGHT_DP = 180;
const DOCK_HEIGHT_FRACTION = 0.35;

/**
 * Decide where live keyboard results render: nowhere when the keyboard is
 * closed or there are no results, inline at the top of the page when docking
 * is not enabled, or docked above the keyboard when it is.
 */
export function decideKeyboardResultsPlacement(
  input: KeyboardResultsPlacementInput,
): KeyboardResultsPlacementDecision {
  if (!input.keyboardVisible || input.resultCount <= 0) {
    return { placement: "none" };
  }
  if (!input.dockEnabled) {
    return { placement: "inline" };
  }
  // The dock exists only to surface results the user cannot see. When the
  // inline metrics are inside the viewport, docking would duplicate them.
  if (input.inlineResultsVisible === true) {
    return { placement: "none" };
  }
  if (input.resultCount < CAPPED_RESULT_COUNT) {
    return { placement: "docked" };
  }
  const height = input.windowHeightDp;
  const maxHeightDp =
    height === undefined || !Number.isFinite(height) || height <= 0
      ? DEFAULT_DOCK_HEIGHT_DP
      : Math.max(
          MIN_DOCK_HEIGHT_DP,
          Math.min(MAX_DOCK_HEIGHT_DP, Math.floor(height * DOCK_HEIGHT_FRACTION)),
        );
  return { placement: "docked", maxHeightDp };
}
