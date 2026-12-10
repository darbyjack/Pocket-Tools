import type { UiNode } from "../model.ts";

export type LiveMetricNode = Extract<UiNode, { readonly type: "metric" }>;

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
