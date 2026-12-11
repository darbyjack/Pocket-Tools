import assert from "node:assert/strict";
import test from "node:test";

import { summaryColumnsForCount, summaryEntryFlexBasis } from "./summary-layout.ts";

test("summary grid balances four items as 2x2 instead of 3+1", () => {
  assert.equal(summaryColumnsForCount(4), 2);
  assert.equal(summaryEntryFlexBasis(4), "48%");
});

test("summary grid keeps single-row layouts for one to three items", () => {
  assert.equal(summaryColumnsForCount(1), 1);
  assert.equal(summaryEntryFlexBasis(1), "100%");
  assert.equal(summaryColumnsForCount(2), 2);
  assert.equal(summaryEntryFlexBasis(2), "48%");
  assert.equal(summaryColumnsForCount(3), 3);
  assert.equal(summaryEntryFlexBasis(3), "31%");
});

test("summary grid caps larger counts at three columns", () => {
  for (const count of [5, 6, 9, 100]) {
    assert.equal(summaryColumnsForCount(count), 3, `count ${count}`);
    assert.equal(summaryEntryFlexBasis(count), "31%", `count ${count}`);
  }
});

test("summary grid normalizes empty and invalid counts", () => {
  for (const count of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(summaryColumnsForCount(count), 0, `count ${count}`);
    assert.equal(summaryEntryFlexBasis(count), "100%", `count ${count}`);
  }
  assert.equal(summaryColumnsForCount(4.9), 2);
});
