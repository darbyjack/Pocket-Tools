import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { parseLicenseNoticeSections, matchesLicenseSearch } from "./license-notice-sections.ts";

test("license notice sections preserve named package attribution and complete source text", async () => {
  const source = await readFile(
    new URL("../../../../THIRD_PARTY_NOTICES.md", import.meta.url),
    "utf8",
  );
  const sections = parseLicenseNoticeSections(source.replace(/^# Third-Party Notices\n/u, ""));

  assert.ok(sections.some((section) => section.title === "QuickJS-NG"));
  assert.ok(sections.some((section) => section.title === "node-forge"));
  assert.ok(
    sections.some((section) => section.text.includes("Copyright (c) 2017-2026 Fabrice Bellard")),
  );
  assert.ok(
    sections.some((section) => section.text.includes("Copyright (c) 2010, Digital Bazaar, Inc.")),
  );
  assert.ok(sections.some((section) => section.text.includes("## Purpose")));
});

test("license search matches package names, body text, and empty queries", () => {
  const section = { title: "QuickJS-NG", text: "MIT License and contributor credits" };
  assert.equal(matchesLicenseSearch(section, "quickjs"), true);
  assert.equal(matchesLicenseSearch(section, "contributor"), true);
  assert.equal(matchesLicenseSearch(section, "apache"), false);
  assert.equal(matchesLicenseSearch(section, "   "), true);
});
