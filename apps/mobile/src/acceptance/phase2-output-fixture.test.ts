import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { inspectMiniAppSource } from "../../../../packages/authoring-tools/src/inspection.ts";

test("independent SDK 1.2 fixture uses generic metric and action style capabilities", async () => {
  const fileUrl = new URL("./fixtures/phase2-generic-output.miniapp.js", import.meta.url);
  const source = await readFile(fileUrl, "utf8");
  const inspection = await inspectMiniAppSource(source, "phase2-generic-output.miniapp.js");

  assert.equal(inspection.manifest.id, "phase2-generic-output");
  assert.equal(inspection.manifest.sdkVersion, "1.2");
  assert.deepEqual(inspection.screens, ["home"]);
  assert.deepEqual(inspection.actions, ["toggleSelected", "removeExample"]);

  const bundled = await readFile(
    new URL("../generated/bundled-mini-apps.json", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(bundled, /phase2-generic-output/u);
});
