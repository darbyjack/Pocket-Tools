import type { UiNode } from "../model.ts";

export type LiveMetricNode = Extract<UiNode, { readonly type: "metric" }>;

/**
 * Index of the top-level page child that contains the first live metric,
 * using the same section/row/column descent as {@link collectLiveMetrics}.
 * Returns -1 when the page has no live metric. Hosts use this to locate
 * the on-screen container whose viewport visibility decides whether the
 * docked keyboard-results strip is needed at all.
 */
export function firstLiveMetricTopLevelIndex(nodes: readonly UiNode[]): number {
  for (let index = 0; index < nodes.length; index += 1) {
    if (containsLiveMetric(nodes[index]!)) return index;
  }
  return -1;
}

function containsLiveMetric(node: UiNode): boolean {
  if (node.type === "metric") return true;
  if (node.type === "section" || node.type === "row" || node.type === "column") {
    return node.children.some((child) => containsLiveMetric(child));
  }
  return false;
}

/** Collect generic metric outputs from a page tree without inspecting app or setting names. */
export function collectLiveMetrics(nodes: readonly UiNode[]): readonly LiveMetricNode[] {
  const metrics: LiveMetricNode[] = [];
  for (const node of nodes) {
    if (node.type === "metric") {
      metrics.push(node);
    } else if (node.type === "section" || node.type === "row" || node.type === "column") {
      metrics.push(...collectLiveMetrics(node.children));
    }
  }
  return metrics;
}
