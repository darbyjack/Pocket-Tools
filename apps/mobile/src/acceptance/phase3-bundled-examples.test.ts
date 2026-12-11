import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { inspectMiniAppSource } from "../../../../packages/authoring-tools/src/inspection.ts";
import { executeMiniAppRender } from "../../../../packages/authoring-tools/src/quickjs.ts";

async function inspectBundledExample(fileName: string) {
  const source = await readFile(
    new URL(`../../../../examples/${fileName}`, import.meta.url),
    "utf8",
  );
  const inspection = await inspectMiniAppSource(source, fileName);
  return { inspection, source };
}

test("Tip Splitter demonstrates SDK 1.2 emphasis, integer steppers, and a toned reset action", async () => {
  const { inspection, source } = await inspectBundledExample("tip-splitter.miniapp.js");
  assert.equal(inspection.manifest.sdkVersion, "1.2");
  assert.match(source, /ui\.numberInput\(\{ setting: "tipPercent", step: 1 \}\)/u);
  assert.match(source, /ui\.numberInput\(\{ setting: "partySize", step: 1 \}\)/u);
  assert.match(source, /emphasis: "prominent"/u);
  assert.match(source, /tone: "secondary"/u);
});

test("Bathroom Pay demonstrates compact steppers and semantic active button styling", async () => {
  const { inspection, source } = await inspectBundledExample("bathroom-pay.miniapp.js");
  assert.equal(inspection.manifest.sdkVersion, "1.2");
  assert.match(source, /ui\.numberInput\(\{ setting: "hoursPerWeek", step: 1 \}\)/u);
  assert.match(source, /ui\.numberInput\(\{ setting: "weeksPerYear", step: 1 \}\)/u);
  assert.match(source, /emphasis: "prominent"/u);
  assert.match(source, /tone: activeTrip === null \? "primary" : "secondary"/u);
  assert.match(source, /active: activeTrip !== null/u);
  // Host Previous/Back (and hardware Back) own navigation back; in-page
  // "Back to timer" navigation buttons were redundant, so they are gone
  // from the bundled script (generic ui.navigation stays available).
  assert.doesNotMatch(source, /Back to timer/u);
});

test("embedded QuickJS renders SDK 1.2 tones and active action state in both bundled tools", async () => {
  const tip = (await inspectBundledExample("tip-splitter.miniapp.js")).source;
  const tipResponse = executeEnvelope(
    await executeMiniAppRender(tip, { billAmount: 80, tipPercent: 20, partySize: 2 }),
  );
  assert.deepEqual(findNode(tipResponse.value?.page, "button"), {
    type: "button",
    label: "Reset inputs",
    action: "resetInputs",
    tone: "secondary",
  });

  const bathroom = (await inspectBundledExample("bathroom-pay.miniapp.js")).source;
  const bathroomResponse = executeEnvelope(
    await executeMiniAppRender(
      bathroom,
      {
        payType: "hourly",
        hourlyRate: 25,
        annualSalary: 75_000,
        hoursPerWeek: 40,
        weeksPerYear: 52,
      },
      { trips: [] },
    ),
  );
  assert.deepEqual(findNode(bathroomResponse.value?.page, "button"), {
    type: "button",
    label: "Start trip",
    action: "startTrip",
    tone: "primary",
    active: false,
  });
});

test("embedded QuickJS gates action tone and active fields at SDK 1.2", async () => {
  for (const sdkVersion of ["1.0", "1.1"]) {
    const source = `import { defineMiniApp, ui } from "@pocket-tools/sdk";
      export default defineMiniApp({
        manifest: { id: "tone-gate", name: "Tone Gate", sdkVersion: "${sdkVersion}" },
        screens: { home() { return ui.page({ children: [ui.button({ label: "Go", action: "go", tone: "primary", active: true })] }); } },
        actions: { go() {} },
      });`;
    await assert.rejects(
      () => executeMiniAppRender(source),
      /Action tone and active state require SDK 1\.2/u,
    );
  }
});

function executeEnvelope(
  value: unknown,
  expectedOk = true,
): {
  readonly ok: boolean;
  readonly value?: { readonly page: unknown };
  readonly error?: { readonly message?: string };
} {
  assert.equal(typeof value, "object");
  const envelope = value as ReturnType<typeof executeEnvelope>;
  assert.equal(envelope.ok, expectedOk);
  return envelope;
}

function findNode(value: unknown, type: string): Record<string, unknown> | undefined {
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findNode(item, type);
      if (found !== undefined) return found;
    }
  } else if (typeof value === "object" && value !== null) {
    const object = value as Record<string, unknown>;
    if (object.type === type) return object;
    for (const child of Object.values(object)) {
      const found = findNode(child, type);
      if (found !== undefined) return found;
    }
  }
  return undefined;
}
