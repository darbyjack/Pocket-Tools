import assert from "node:assert/strict";
import test from "node:test";

import type { UiNode } from "../model.ts";
import { collectLiveMetrics } from "./keyboard-results.ts";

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

test("does not infer metric outputs from input names or text content", () => {
  const children = [
    { type: "number-input", setting: "result", label: "Amount" },
    { type: "text", text: "42" },
  ] as unknown as UiNode[];

  assert.deepEqual(collectLiveMetrics(children), []);
});
