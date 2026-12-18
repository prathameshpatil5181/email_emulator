export type PlaceholderKind = "text" | "color" | "url" | "html";

export interface Placeholder {
  name: string;
  count: number;
  kind: PlaceholderKind;
  firstLine: number;
}

export interface ParsedMatch {
  name: string;
  start: number;
  end: number;
  line: number;
  standalone: boolean;
}

/** Matches `${NAME}` (also allows inner whitespace and dotted names). */
export const PLACEHOLDER_PATTERN = /\$\{\s*([A-Za-z_][A-Za-z0-9_.-]*)\s*\}/g;

function lineNumberAt(text: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index; i++) {
    if (text.charCodeAt(i) === 10) line++;
  }
  return line;
}

/** True when the placeholder sits alone on its line (ignoring whitespace). */
function isStandalone(text: string, start: number, end: number): boolean {
  const lineStart = text.lastIndexOf("\n", start - 1) + 1;
  let lineEnd = text.indexOf("\n", end);
  if (lineEnd === -1) lineEnd = text.length;
  return text.slice(lineStart, start).trim() === "" && text.slice(end, lineEnd).trim() === "";
}

export function findMatches(template: string): ParsedMatch[] {
  const matches: ParsedMatch[] = [];
  PLACEHOLDER_PATTERN.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = PLACEHOLDER_PATTERN.exec(template)) !== null) {
    const name = m[1];
    if (!name) continue;
    const start = m.index;
    const end = start + m[0].length;
    matches.push({
      name,
      start,
      end,
      line: lineNumberAt(template, start),
      standalone: isStandalone(template, start, end),
    });
  }
  return matches;
}

function inferKind(name: string, matches: ParsedMatch[]): PlaceholderKind {
  if (/(^|_)(COLOR|COLOUR)(_|$)/i.test(name) || /COLOR|COLOUR/i.test(name)) return "color";
  if (/(^|_)(URL|URI|LINK|IMAGE|IMG|BACKGROUND|HREF|SRC)(_|$)/i.test(name) || /URL|URI|LINK|IMAGE|IMG|BACKGROUND/i.test(name)) {
    return "url";
  }
  if (/(BODY|HTML|CONTENT|BLOCK|SNIPPET)$/i.test(name)) return "html";
  // A placeholder that always stands alone as element content is almost always an HTML fragment
  // (for example the company logo row). Attribute or inline-text placeholders never are.
  if (matches.length > 0 && matches.every((m) => m.standalone)) return "html";
  return "text";
}

export function parsePlaceholders(template: string): Placeholder[] {
  const matches = findMatches(template);
  const byName = new Map<string, ParsedMatch[]>();
  for (const m of matches) {
    const list = byName.get(m.name);
    if (list) list.push(m);
    else byName.set(m.name, [m]);
  }
  return [...byName.entries()].map(([name, list]) => ({
    name,
    count: list.length,
    kind: inferKind(name, list),
    firstLine: list[0]!.line,
  }));
}

export interface SubstituteResult {
  html: string;
  missing: string[];
  used: string[];
}

/**
 * Replaces every `${NAME}` with its value, inserted verbatim (no HTML escaping),
 * which matches how HTML-fragment placeholders (MESSAGEBODY, COMPANYLOGO) are used.
 * A single pass means a value that itself contains `${OTHER}` is not expanded again.
 */
export function substitute(template: string, values: Record<string, unknown>): SubstituteResult {
  const missing = new Set<string>();
  const used = new Set<string>();
  const html = template.replace(PLACEHOLDER_PATTERN, (_whole, rawName: string) => {
    const name = rawName;
    used.add(name);
    const value = values[name];
    if (value === undefined || value === null) {
      missing.add(name);
      return "";
    }
    return typeof value === "string" ? value : String(value);
  });
  return { html, missing: [...missing], used: [...used] };
}

/** Returns a friendly message when the HTML isn't a full document, otherwise null. */
export function validateHtmlDocument(html: string): string | null {
  const trimmed = html.trim();
  if (!trimmed) return "The template is empty. It must be a complete HTML document starting with <html> and ending with </html>.";
  const startsWithHtml =
    /^(?:<!doctype\s+html[^>]*>\s*)?<html[\s>]/i.test(trimmed) ||
    /^(?:<!--[\s\S]*?-->\s*)+(?:<!doctype\s+html[^>]*>\s*)?<html[\s>]/i.test(trimmed) ||
    /^<!doctype\s+html[^>]*>[\s\S]*<html[\s>]/i.test(trimmed);
  // Like browsers (and the emulator library), allow whitespace or comments after </html>.
  const endsWithHtml = /<\/html>\s*(?:<!--[\s\S]*?-->\s*)*$/i.test(trimmed);
  if (!startsWithHtml && !endsWithHtml) {
    return 'The template must be a complete HTML document: it needs to start with <html> (optionally after <!DOCTYPE html>) and end with </html>.';
  }
  if (!startsWithHtml) {
    return "The template needs to start with <!DOCTYPE html> or <html>. The email emulator previews full email documents only.";
  }
  if (!endsWithHtml) {
    return "The template needs to end with </html>. The email emulator previews full email documents only.";
  }
  return null;
}
