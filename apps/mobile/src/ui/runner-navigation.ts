export interface RunnerBackButtonLabels {
  readonly visible: "Back" | "Previous";
  readonly accessibility: "Back to tools" | "Previous: back to previous tool screen";
}

export function runnerBackButtonLabels(canGoBack: boolean): RunnerBackButtonLabels {
  // The accessible name must contain the visible label ("Previous" / "Back")
  // so voice-control users can invoke the button by speaking what they see.
  return canGoBack
    ? { visible: "Previous", accessibility: "Previous: back to previous tool screen" }
    : { visible: "Back", accessibility: "Back to tools" };
}
