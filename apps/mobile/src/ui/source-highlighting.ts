export type SourceTokenKind = "plain" | "keyword" | "string" | "comment" | "number";

export interface SourceToken {
  readonly kind: SourceTokenKind;
  readonly text: string;
}

const TOKEN_PATTERN =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|`(?:\\.|[^`])*`|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b(?:async|await|break|case|catch|const|continue|default|else|export|false|finally|for|function|if|import|let|new|null|return|switch|throw|true|try|typeof|undefined|var|while)\b|\b\d+(?:\.\d+)?\b)/gu;

export function tokenizeSourceLine(line: string): readonly SourceToken[] {
  const tokens: SourceToken[] = [];
  let offset = 0;

  for (const match of line.matchAll(TOKEN_PATTERN)) {
    const text = match[0];
    const index = match.index;
    if (index > offset) tokens.push({ kind: "plain", text: line.slice(offset, index) });
    tokens.push({ kind: tokenKind(text), text });
    offset = index + text.length;
  }

  if (offset < line.length || tokens.length === 0) {
    tokens.push({ kind: "plain", text: line.slice(offset) });
  }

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

function tokenKind(text: string): SourceTokenKind {
  if (text.startsWith("//") || text.startsWith("/*")) return "comment";
  if (/^[`"']/u.test(text)) return "string";
  if (/^\d/u.test(text)) return "number";
  return "keyword";
}
