export interface RunnerBackButtonLabels {
  readonly visible: "Back" | "Previous";
  readonly accessibility: "Back to tools" | "Back to previous tool screen";
}

export function runnerBackButtonLabels(canGoBack: boolean): RunnerBackButtonLabels {
  return canGoBack
    ? { visible: "Previous", accessibility: "Back to previous tool screen" }
    : { visible: "Back", accessibility: "Back to tools" };
}
