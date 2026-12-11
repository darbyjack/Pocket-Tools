/**
 * Static 48dp touch-target audit for apps/mobile/src/ui/*.tsx.
 *
 * Convention established by this audit: every <Pressable>/<TouchableOpacity>
 * must declare, in its base style (first `styles.*` reference in the style
 * prop, or an inline style object), either:
 *   - minHeight/height >= 48 AND minWidth/width >= 48, or
 *   - minHeight/height >= 48 AND a stretchy width (flex: 1, flexGrow >= 1,
 *     alignSelf: "stretch", or width: "100%"), which makes the control as
 *     wide as its row on any real device.
 *
 * `hitSlop` never satisfies this audit: it is a supplement for a real 48dp
 * box around a small icon, not a substitute for one. This test checks
 * *declared styles only* — not rendered sizes, platform minimums (e.g. the
 * native Switch), or layout outcomes. Device verification is still required.
 *
 * All files must have zero violations. Phase 4 integration cleared the
 * original ratchet (25 entries in files outside the accessibility
 * workstream's ownership); KNOWN_VIOLATIONS is intentionally empty so
 * any future violation anywhere fails this test.
 *
 * Manual TalkBack/device checklist this audit cannot replace:
 *  - Traverse every screen with TalkBack on, in visual order; confirm each
 *    stop has a correct role/state/label and no unnamed controls.
 *  - At maximum Android font/display scaling, confirm titles wrap whole-word,
 *    stepper values (100+) are fully visible, and rows stack instead of crush.
 *  - With the soft keyboard open, confirm live results are visible and are
 *    announced once (polite) when they change, without per-keystroke chatter.
 *  - Confirm text entry keeps the cursor where typed (no reset/jump) for
 *    text, decimal, and money inputs, including while steppers are tapped.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const MIN_TOUCH_TARGET_DP = 48;

const OWNED_FILES = new Set(["ProductHeader.tsx", "SettingControl.tsx", "MiniAppRenderer.tsx"]);

// Ratcheted violations, keyed "File.tsx:baseStyleName" (or the tag line
// when no style is declared). Cleared in Phase 4 integration: every
// violation found by this audit was fixed (minWidth/minHeight 48 declared
// on the base styles), so the ratchet is now empty and any future
// violation anywhere fails the test.
const KNOWN_VIOLATIONS: ReadonlySet<string> = new Set<string>([]);

interface DeclaredStyle {
  readonly minHeight?: number;
  readonly height?: number;
  readonly minWidth?: number;
  readonly width?: number;
  readonly stretchyWidth: boolean;
}

interface Violation {
  readonly file: string;
  readonly line: number;
  readonly key: string;
  readonly reason: string;
}

const uiDirectory = dirname(fileURLToPath(import.meta.url));

function skipString(source: string, start: number): number {
  const quote = source[start];
  let index = start + 1;
  while (index < source.length) {
    const char = source[index];
    if (char === "\\") index += 2;
    else if (char === quote) return index + 1;
    else index += 1;
  }
  return index;
}

function skipComment(source: string, start: number): number {
  if (source[start + 1] === "/") {
    const end = source.indexOf("\n", start);
    return end === -1 ? source.length : end;
  }
  const end = source.indexOf("*/", start + 2);
  return end === -1 ? source.length : end + 2;
}

/** Index of the `}` matching the `{` at `openIndex`, respecting strings/comments. */
function matchingBrace(source: string, openIndex: number): number {
  let depth = 0;
  let index = openIndex;
  while (index < source.length) {
    const char = source[index];
    if (char === '"' || char === "'" || char === "`") {
      index = skipString(source, index);
    } else if (char === "/" && (source[index + 1] === "/" || source[index + 1] === "*")) {
      index = skipComment(source, index);
    } else if (char === "{") {
      depth += 1;
      index += 1;
    } else if (char === "}") {
      depth -= 1;
      if (depth === 0) return index;
      index += 1;
    } else {
      index += 1;
    }
  }
  return source.length - 1;
}

function numericProp(block: string, prop: string): number | undefined {
  const match = new RegExp(`\\b${prop}\\s*:\\s*(\\d+(?:\\.\\d+)?)`).exec(block);
  return match === null ? undefined : Number(match[1]);
}

function parseDeclaredStyle(block: string): DeclaredStyle {
  const flexGrow = numericProp(block, "flexGrow");
  const flex = numericProp(block, "flex");
  const minHeight = numericProp(block, "minHeight");
  const height = numericProp(block, "height");
  const minWidth = numericProp(block, "minWidth");
  const width = numericProp(block, "width");
  return {
    ...(minHeight === undefined ? {} : { minHeight }),
    ...(height === undefined ? {} : { height }),
    ...(minWidth === undefined ? {} : { minWidth }),
    ...(width === undefined ? {} : { width }),
    stretchyWidth:
      (flex !== undefined && flex >= 1) ||
      (flexGrow !== undefined && flexGrow >= 1) ||
      /alignSelf\s*:\s*"stretch"/.test(block) ||
      /width\s*:\s*"100%"/.test(block),
  };
}

/** Top-level style name -> declared dimensions, from every StyleSheet.create in the file. */
function parseStyles(source: string): Map<string, DeclaredStyle> {
  const styles = new Map<string, DeclaredStyle>();
  const createPattern = /StyleSheet\.create\s*\(/g;
  let createMatch: RegExpExecArray | null;
  while ((createMatch = createPattern.exec(source)) !== null) {
    const objectOpen = source.indexOf("{", createMatch.index + createMatch[0].length);
    if (objectOpen === -1) continue;
    const objectClose = matchingBrace(source, objectOpen);
    let index = objectOpen + 1;
    while (index < objectClose) {
      const keyMatch = /[A-Za-z_$][\w$]*/y;
      keyMatch.lastIndex = index;
      const key = keyMatch.exec(source);
      if (key === null) {
        index += 1;
        continue;
      }
      const name = key[0];
      index = keyMatch.lastIndex;
      // Expect ":" then a value; only object values are style blocks.
      let cursor = index;
      while (cursor < objectClose && /\s/.test(source[cursor] ?? "")) cursor += 1;
      if (source[cursor] !== ":") {
        index = cursor + 1;
        continue;
      }
      cursor += 1;
      while (cursor < objectClose && /\s/.test(source[cursor] ?? "")) cursor += 1;
      if (source[cursor] === "{") {
        const blockClose = matchingBrace(source, cursor);
        styles.set(name, parseDeclaredStyle(source.slice(cursor, blockClose + 1)));
        index = blockClose + 1;
      } else {
        index = cursor + 1;
      }
    }
    createPattern.lastIndex = objectClose + 1;
  }
  return styles;
}

interface PressableTag {
  readonly line: number;
  readonly tagText: string;
}

/** Opening <Pressable>/<TouchableOpacity> tags, brace-aware so `=>` in props is not a tag end. */
function findPressableTags(source: string): PressableTag[] {
  const tags: PressableTag[] = [];
  const tagPattern = /<(Pressable|TouchableOpacity)(?=[\s>{/])/g;
  let match: RegExpExecArray | null;
  while ((match = tagPattern.exec(source)) !== null) {
    let depth = 0;
    let index = match.index + match[0].length;
    let end = -1;
    while (index < source.length) {
      const char = source[index];
      if (char === '"' || char === "'" || char === "`") {
        index = skipString(source, index);
      } else if (char === "/" && (source[index + 1] === "/" || source[index + 1] === "*")) {
        index = skipComment(source, index);
      } else if (char === "{") {
        depth += 1;
        index += 1;
      } else if (char === "}") {
        depth -= 1;
        index += 1;
      } else if (char === ">" && depth === 0) {
        end = index;
        break;
      } else {
        index += 1;
      }
    }
    if (end === -1) continue;
    const line = source.slice(0, match.index).split("\n").length;
    tags.push({ line, tagText: source.slice(match.index, end + 1) });
    tagPattern.lastIndex = end + 1;
  }
  return tags;
}

function firstStyleReference(tagText: string): string | undefined {
  const styleMatch = /\bstyle\s*=\s*\{/.exec(tagText);
  if (styleMatch === null) return undefined;
  const openBrace = tagText.indexOf("{", styleMatch.index);
  const closeBrace = matchingBrace(tagText, openBrace);
  const expression = tagText.slice(openBrace, closeBrace + 1);
  const reference = /styles\.([A-Za-z_$][\w$]*)/.exec(expression);
  return reference?.[1];
}

function inlineDimensions(tagText: string): DeclaredStyle {
  const styleMatch = /\bstyle\s*=\s*\{/.exec(tagText);
  if (styleMatch === null) return { stretchyWidth: false };
  const openBrace = tagText.indexOf("{", styleMatch.index);
  const closeBrace = matchingBrace(tagText, openBrace);
  // Only literals inside {...} objects count; `styles.foo` text has no such props.
  const expression = tagText.slice(openBrace, closeBrace + 1);
  const withoutRefs = expression.replace(/styles\.[A-Za-z_$][\w$]*/g, "");
  return parseDeclaredStyle(withoutRefs);
}

function auditFile(file: string, source: string): Violation[] {
  const styles = parseStyles(source);
  const violations: Violation[] = [];
  for (const tag of findPressableTags(source)) {
    const baseName = firstStyleReference(tag.tagText);
    const base = baseName === undefined ? undefined : styles.get(baseName);
    const inline = inlineDimensions(tag.tagText);
    const key = `${file}:${baseName ?? `line-${tag.line}`}`;
    if (base === undefined && inline.minHeight === undefined && inline.height === undefined) {
      violations.push({
        file,
        line: tag.line,
        key,
        reason: "no declared base style with MinHeight/MinWidth; resolve the style in this file",
      });
      continue;
    }
    const declaredHeight = inline.minHeight ?? inline.height ?? base?.minHeight ?? base?.height;
    const declaredWidth = inline.minWidth ?? inline.width ?? base?.minWidth ?? base?.width;
    const stretchyWidth = inline.stretchyWidth || (base?.stretchyWidth ?? false);
    const reasons: string[] = [];
    if (declaredHeight === undefined || declaredHeight < MIN_TOUCH_TARGET_DP) {
      reasons.push(`declared height ${declaredHeight ?? "none"}dp < ${MIN_TOUCH_TARGET_DP}dp`);
    }
    if (!stretchyWidth && (declaredWidth === undefined || declaredWidth < MIN_TOUCH_TARGET_DP)) {
      reasons.push(
        `declared width ${declaredWidth ?? "none"}dp < ${MIN_TOUCH_TARGET_DP}dp and not stretchy`,
      );
    }
    if (reasons.length > 0) {
      violations.push({ file, line: tag.line, key, reason: reasons.join("; ") });
    }
  }
  return violations;
}

function auditUiDirectory(): { readonly files: number; readonly violations: Violation[] } {
  const files = readdirSync(uiDirectory).filter((file) => file.endsWith(".tsx"));
  const violations = files.flatMap((file) =>
    auditFile(file, readFileSync(join(uiDirectory, file), "utf8")),
  );
  return { files: files.length, violations };
}

test("touch-target audit actually scans the UI directory and owned pressables", () => {
  const { files, violations } = auditUiDirectory();
  assert.ok(files >= 15, `expected the full ui directory, scanned ${files} files`);
  const ownedPressables = violations.filter((violation) => OWNED_FILES.has(violation.file));
  // Owned files contain steppers/chips/buttons; a zero count here would mean
  // the scanner stopped seeing owned pressables entirely.
  const ownedSource = [...OWNED_FILES]
    .map((file) => readFileSync(join(uiDirectory, file), "utf8"))
    .join("\n");
  const ownedTagCount = findPressableTags(ownedSource).length;
  assert.ok(ownedTagCount >= 10, `expected >=10 owned pressables, found ${ownedTagCount}`);
  assert.deepEqual(ownedPressables, [], "owned files must meet the 48dp convention");
});

test("no new touch-target violations beyond the ratcheted known list", () => {
  const { violations } = auditUiDirectory();
  const unknown = violations.filter((violation) => !KNOWN_VIOLATIONS.has(violation.key));
  assert.deepEqual(
    unknown.map((violation) => `${violation.key} (line ${violation.line}): ${violation.reason}`),
    [],
    "new declared-style touch-target violations; fix the style or (other workstreams only) ratchet it in KNOWN_VIOLATIONS",
  );
});
