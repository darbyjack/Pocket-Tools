import assert from "node:assert/strict";
import test from "node:test";

import type { UiNode } from "../model.ts";
import { collectLiveMetrics, firstLiveMetricTopLevelIndex } from "./keyboard-results.ts";

test("collects nested generic result metrics in display order", () => {
  const children = [
    { type: "number-input", setting: "amount" },
    {
      type: "section",
      title: "Result",
      children: [
        { type: "metric", label: "Total", value: 42, format: "money" },
        {
          type: "row",
          children: [{ type: "metric", label: "Per person", value: 14, format: "money" }],
        },
      ],
    },
    { type: "text", text: "A note" },
  ] as unknown as UiNode[];

  assert.deepEqual(
    collectLiveMetrics(children).map(({ label, value }) => [label, value]),
    [
      ["Total", 42],
      ["Per person", 14],
    ],
  );
});

test("locates the top-level child containing the first live metric", () => {
  const metric = { type: "metric", label: "Total", value: 42, format: "money" };
  const text = { type: "text", text: "A note" };
  // Metric at the top level.
  assert.equal(firstLiveMetricTopLevelIndex([text, metric] as unknown as UiNode[]), 1);
  // Metric nested in section/row/column containers.
  const nested = [
    text,
    {
      type: "section",
      title: "Result",
      children: [{ type: "row", children: [metric] }],
    },
    text,
  ] as unknown as UiNode[];
  assert.equal(firstLiveMetricTopLevelIndex(nested), 1);
  // Summary values are not live metrics.
  const summaryOnly = [
    { type: "summary", title: "Today", values: [{ label: "Trips", value: 1, format: "number" }] },
  ] as unknown as UiNode[];
  assert.equal(firstLiveMetricTopLevelIndex(summaryOnly), -1);
  // Metrics inside lists are not collected, so they do not count.
  const inList = [
    { type: "list", items: [{ type: "metric", label: "Total", value: 42, format: "money" }] },
  ] as unknown as UiNode[];
  assert.equal(firstLiveMetricTopLevelIndex(inList), -1);
  assert.equal(firstLiveMetricTopLevelIndex([]), -1);
});

test("does not infer metric outputs from input names or text content", () => {
  const children = [
    { type: "number-input", setting: "result", label: "Amount" },
    { type: "text", text: "42" },
  ] as unknown as UiNode[];

  assert.deepEqual(collectLiveMetrics(children), []);
});
