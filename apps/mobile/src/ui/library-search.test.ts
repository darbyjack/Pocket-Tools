import assert from "node:assert/strict";
import test from "node:test";

import type { InstalledMiniApp } from "../storage/database.ts";
import { filterLibraryApps, partitionLibraryApps } from "./library-search.ts";

const apps: readonly InstalledMiniApp[] = [
  createApp({ id: "a", name: "Tip Splitter", description: "Split the bill", isPinned: true }),
  createApp({ id: "b", name: "Long timer", description: "A useful countdown" }),
  createApp({ id: "c", name: "Bathroom Pay", description: "Cost per visit" }),
];

test("library search is case-insensitive, matches description, and ignores surrounding spaces", () => {
  assert.deepEqual(
    filterLibraryApps(apps, "  SPLIT  ").map((app) => app.id),
    ["a"],
  );
  assert.deepEqual(
    filterLibraryApps(apps, "COUNTDOWN").map((app) => app.id),
    ["b"],
  );
  assert.deepEqual(filterLibraryApps(apps, "missing"), []);
  assert.deepEqual(filterLibraryApps(apps, "   "), apps);
});

test("library partition separates pinned tools while preserving order", () => {
  assert.deepEqual(partitionLibraryApps(apps), {
    pinned: [apps[0]],
    other: [apps[1], apps[2]],
  });
});

function createApp(input: {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly isPinned?: boolean;
}): InstalledMiniApp {
  return {
    id: input.id,
    name: input.name,
    description: input.description,
    activeSource: "source",
    lastKnownGoodSource: "source",
    installedAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    isPinned: input.isPinned ?? false,
  };
}
