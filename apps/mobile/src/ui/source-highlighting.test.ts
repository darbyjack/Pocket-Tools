import assert from "node:assert/strict";
import test from "node:test";

import { miniAppSourceLine, sourceLineStart, tokenizeSourceLine } from "./source-highlighting.ts";

test("source tokenizer highlights JavaScript categories and preserves every character", () => {
  const line = `const amount = 12.5; // total`;
  const tokens = tokenizeSourceLine(line);
  assert.equal(tokens.map((token) => token.text).join(""), line);
  assert.deepEqual(
    tokens.filter((token) => token.kind !== "plain").map(({ kind, text }) => [kind, text]),
    [
      ["keyword", "const"],
      ["number", "12.5"],
      ["comment", "// total"],
    ],
  );
});

test("source line offsets and runtime stack locations are actionable only when valid", () => {
  assert.equal(sourceLineStart("first\nsecond\nthird", 2), 6);
  assert.equal(sourceLineStart("first\nsecond", 3), null);
  assert.equal(miniAppSourceLine("SyntaxError at home (miniapp.js:12:4)"), 12);
  assert.equal(miniAppSourceLine("INSTALLATION_FAILED: no source location"), null);
  assert.equal(miniAppSourceLine("miniapp.js:0"), null);
});

test("unterminated escaped template text is scanned in one pass", () => {
  const adversarial = `\`${"\\_".repeat(50_000)}`;
  const tokens = tokenizeSourceLine(adversarial);
  assert.deepEqual(tokens, [{ kind: "string", text: adversarial }]);
});
