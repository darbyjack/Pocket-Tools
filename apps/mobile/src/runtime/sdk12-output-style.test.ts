import assert from "node:assert/strict";
import test from "node:test";

import { ui } from "@pocket-tools/sdk-contract";

import type { MiniAppInspection } from "../model.ts";
import { validateSdkPageNode } from "./sdk12-multiline-ui.ts";

function inspection(sdkVersion: "1.0" | "1.1" | "1.2"): MiniAppInspection {
  return {
    manifest: { id: "generic-output", name: "Generic Output", sdkVersion },
    settings: {},
    collections: {},
    screens: ["home"],
    actions: ["choose", "remove"],
  };
}

function page(child: unknown) {
  return { type: "page", title: "Generic Output", children: [child] };
}

test("SDK 1.2 supports generic metric emphasis and button tone/active semantics", () => {
  const current = inspection("1.2");
  const metric = ui.metric({ label: "Total", value: 12, emphasis: "prominent" });
  const activeAction = ui.button({
    label: "Selected option",
    action: "choose",
    tone: "secondary",
    active: true,
  });
  const destructiveAction = ui.button({
    label: "Remove",
    action: "remove",
    intent: "destructive",
    tone: "destructive",
  });

  assert.doesNotThrow(() => validateSdkPageNode(page(metric), current));
  assert.doesNotThrow(() => validateSdkPageNode(page(activeAction), current));
  assert.doesNotThrow(() => validateSdkPageNode(page(destructiveAction), current));
});

test("SDK 1.0 and 1.1 definitions reject the new optional output properties", () => {
  for (const sdkVersion of ["1.0", "1.1"] as const) {
    const current = inspection(sdkVersion);
    assert.throws(
      () =>
        validateSdkPageNode(
          page({ type: "metric", label: "Total", value: 12, emphasis: "prominent" }),
          current,
        ),
      /Metric emphasis requires SDK 1\.2/,
    );
    assert.throws(
      () =>
        validateSdkPageNode(
          page({ type: "button", label: "Choose", action: "choose", active: true }),
          current,
        ),
      /Action tone and active state require SDK 1\.2/,
    );
  }
});

test("output emphasis and tones reject unknown values and contradictory destructive styling", () => {
  const current = inspection("1.2");
  assert.throws(
    () =>
      validateSdkPageNode(
        page({ type: "metric", label: "Total", value: 12, emphasis: "huge" }),
        current,
      ),
    /Expected normal or prominent metric emphasis/,
  );
  assert.throws(
    () =>
      validateSdkPageNode(
        page({ type: "button", label: "Choose", action: "choose", tone: "loud" }),
        current,
      ),
    /Expected primary, secondary, tertiary, or destructive action tone/,
  );
  assert.throws(
    () =>
      validateSdkPageNode(
        page({ type: "button", label: "Remove", action: "remove", tone: "destructive" }),
        current,
      ),
    /A destructive visual tone requires destructive action intent/,
  );
});
