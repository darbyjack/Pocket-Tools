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

export interface KeyboardResultsPlacementInput {
  readonly keyboardVisible: boolean;
  readonly resultCount: number;
  readonly dockEnabled: boolean;
  readonly windowHeightDp?: number;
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
