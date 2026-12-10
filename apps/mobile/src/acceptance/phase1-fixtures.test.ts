import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { inspectMiniAppSource } from "../../../../packages/authoring-tools/src/inspection.ts";

const fixtures = [
  {
    id: "phase1-timer-no-icon",
    fileName: "phase1-timer-no-icon.miniapp.js",
    icon: undefined,
    screens: ["home"],
    actions: ["startTimer", "stopTimer"],
  },
  {
    id: "phase1-unknown-icon",
    fileName: "phase1-unknown-icon.miniapp.js",
    icon: "legacy-unmapped-glyph",
    screens: ["home"],
    actions: [],
  },
  {
    id: "phase1-navigation-fixture",
    fileName: "phase1-navigation.miniapp.js",
    icon: "calendar",
    screens: ["home", "details"],
    actions: [],
  },
  {
    id: "phase1-generic-inputs",
    fileName: "phase1-generic-inputs.miniapp.js",
    icon: "money",
    screens: ["home"],
    actions: [],
  },
] as const;

for (const fixture of fixtures) {
  test(`validates the temporary ${fixture.id} SDK fixture`, async () => {
    const fileUrl = new URL(`./fixtures/${fixture.fileName}`, import.meta.url);
    const source = await readFile(fileUrl, "utf8");
    const inspection = await inspectMiniAppSource(source, fixture.fileName);

    assert.equal(inspection.manifest.id, fixture.id);
    assert.equal(inspection.manifest.icon, fixture.icon);
    assert.deepEqual(inspection.screens, fixture.screens);
    assert.deepEqual(inspection.actions, fixture.actions);
    if (fixture.id === "phase1-generic-inputs") {
      assert.deepEqual(
        Object.fromEntries(
          Object.entries(inspection.settings).map(([name, item]) => [name, item.type]),
        ),
        { itemName: "text", quantity: "number", unitPrice: "money" },
      );
    }
  });
}

test("keeps Phase 1 demonstration fixtures out of the bundled tool library", async () => {
  const bundled = await readFile(
    new URL("../generated/bundled-mini-apps.json", import.meta.url),
    "utf8",
  );

  for (const { id } of fixtures) assert.doesNotMatch(bundled, new RegExp(id, "u"));
});
