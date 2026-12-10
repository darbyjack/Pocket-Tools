import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { inspectMiniAppSource } from "../../../../packages/authoring-tools/src/inspection.ts";

test("temporary SDK 1.2 stepper fixture declares explicit integer bounds and step", async () => {
  const source = await readFile(
    new URL("./fixtures/phase2-explicit-stepper.miniapp.js", import.meta.url),
    "utf8",
  );
  const inspection = await inspectMiniAppSource(source, "phase2-explicit-stepper.miniapp.js");

  assert.equal(inspection.manifest.sdkVersion, "1.2");
  const count = inspection.settings.count;
  assert.ok(count?.type === "number");
  assert.equal(count.min, 0);
  assert.equal(count.max, 6);
  assert.match(source, /ui\.numberInput\(\{\s*setting: "count", step: 1, decimalPlaces: 0\s*\}\)/);
});
