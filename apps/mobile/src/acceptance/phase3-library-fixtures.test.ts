import assert from "node:assert/strict";
import test from "node:test";

import { inspectMiniAppSource } from "../../../../packages/authoring-tools/src/inspection.ts";
import { PHASE3_LIBRARY_FIXTURES } from "./fixtures/phase3-library.ts";

test("temporary library scalability pack has ten valid tools and representative edge cases", async () => {
  assert.equal(PHASE3_LIBRARY_FIXTURES.length, 10);
  const inspections = await Promise.all(
    PHASE3_LIBRARY_FIXTURES.map(({ source }, index) =>
      inspectMiniAppSource(source, `library-fixture-${index + 1}.miniapp.js`),
    ),
  );

  assert.equal(new Set(inspections.map(({ manifest }) => manifest.id)).size, 10);
  const longNameIndex = PHASE3_LIBRARY_FIXTURES.findIndex(({ hasLongName }) => hasLongName);
  const missingIconIndex = PHASE3_LIBRARY_FIXTURES.findIndex(
    ({ hasMissingIcon }) => hasMissingIcon,
  );
  const unknownIconIndex = PHASE3_LIBRARY_FIXTURES.findIndex(
    ({ hasUnknownIcon }) => hasUnknownIcon,
  );
  assert.match(inspections[longNameIndex]?.manifest.name ?? "", /Narrow Home Layouts/);
  assert.equal(inspections[missingIconIndex]?.manifest.icon, undefined);
  assert.equal(inspections[unknownIconIndex]?.manifest.icon, "p3-unmapped-icon");
  assert.deepEqual(
    PHASE3_LIBRARY_FIXTURES.filter(({ activeTimer }) => activeTimer).map(({ id }) => id),
    ["p3-library-05", "p3-library-10"],
  );
});
