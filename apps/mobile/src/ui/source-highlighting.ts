export type SourceTokenKind = "plain" | "keyword" | "string" | "comment" | "number";

export interface SourceToken {
  readonly kind: SourceTokenKind;
  readonly text: string;
}

const KEYWORDS = new Set([
  "async",
  "await",
  "break",
  "case",
  "catch",
  "const",
  "continue",
  "default",
  "else",
  "export",
  "false",
  "finally",
  "for",
  "function",
  "if",
  "import",
  "let",
  "new",
  "null",
  "return",
  "switch",
  "throw",
  "true",
  "try",
  "typeof",
  "undefined",
  "var",
  "while",
]);

export function tokenizeSourceLine(line: string): readonly SourceToken[] {
  const tokens: SourceToken[] = [];
  let offset = 0;
  while (offset < line.length) {
    const start = offset;
    const current = line[offset];
    const next = line[offset + 1];

    if (current === "/" && next === "/") {
      pushToken(tokens, "comment", line.slice(offset));
      break;
    }
    if (current === "/" && next === "*") {
      const close = line.indexOf("*/", offset + 2);
      offset = close < 0 ? line.length : close + 2;
      pushToken(tokens, "comment", line.slice(start, offset));
      continue;
    }
    if (current === "`" || current === '"' || current === "'") {
      offset = scanQuotedString(line, offset, current);
      pushToken(tokens, "string", line.slice(start, offset));
      continue;
    }
    if (isDigit(current)) {
      offset = scanNumber(line, offset);
      pushToken(tokens, "number", line.slice(start, offset));
      continue;
    }
    if (isIdentifierStart(current)) {
      offset += 1;
      while (isIdentifierPart(line[offset])) offset += 1;
      const text = line.slice(start, offset);
      pushToken(tokens, KEYWORDS.has(text) ? "keyword" : "plain", text);
      continue;
    }

    offset += 1;
    while (offset < line.length && !isSpecialStart(line[offset], line[offset + 1])) {
      offset += 1;
    }
    pushToken(tokens, "plain", line.slice(start, offset));
  }

  if (tokens.length === 0) tokens.push({ kind: "plain", text: "" });
  return tokens;
}

export function sourceLineStart(source: string, oneBasedLine: number): number | null {
  if (!Number.isInteger(oneBasedLine) || oneBasedLine < 1) return null;
  let offset = 0;
  for (let line = 1; line < oneBasedLine; line += 1) {
    const newline = source.indexOf("\n", offset);
    if (newline < 0) return null;
    offset = newline + 1;
  }
  return offset;
}

export function miniAppSourceLine(errorText: string): number | null {
  const match = /\(miniapp\.js:(\d+)(?::\d+)?\)/u.exec(errorText);
  if (match === null) return null;
  const line = Number(match[1]);
  return Number.isSafeInteger(line) && line > 0 ? line : null;
}

function scanQuotedString(line: string, start: number, quote: string): number {
  let offset = start + 1;
  while (offset < line.length) {
    const current = line[offset];
    if (current === "\\") {
      offset += 2;
      continue;
    }
    offset += 1;
    if (current === quote) break;
  }
  return Math.min(offset, line.length);
}

function scanNumber(line: string, start: number): number {
  let offset = start + 1;
  while (isDigit(line[offset])) offset += 1;
  if (line[offset] === "." && isDigit(line[offset + 1])) {
    offset += 1;
    while (isDigit(line[offset])) offset += 1;
  }
  return offset;
}

function isSpecialStart(current: string | undefined, next: string | undefined): boolean {
  return (
    current === "`" ||
    current === '"' ||
    current === "'" ||
    isDigit(current) ||
    isIdentifierStart(current) ||
    (current === "/" && (next === "/" || next === "*"))
  );
}

function isDigit(value: string | undefined): boolean {
  return value !== undefined && value >= "0" && value <= "9";
}

function isIdentifierStart(value: string | undefined): boolean {
  return (
    value !== undefined &&
    ((value >= "a" && value <= "z") ||
      (value >= "A" && value <= "Z") ||
      value === "_" ||
      value === "$")
  );
}

function isIdentifierPart(value: string | undefined): boolean {
  return isIdentifierStart(value) || isDigit(value);
}

function pushToken(tokens: SourceToken[], kind: SourceTokenKind, text: string): void {
  if (text.length === 0) return;
  const previous = tokens[tokens.length - 1];
  if (previous?.kind === kind && kind === "plain") {
    tokens[tokens.length - 1] = { kind, text: previous.text + text };
  } else {
    tokens.push({ kind, text });
  }
}
