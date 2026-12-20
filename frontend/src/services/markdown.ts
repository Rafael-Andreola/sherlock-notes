export interface MarkdownSegment {
  text: string;
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
}

export interface MarkdownLine {
  text: string;
  segments: MarkdownSegment[];
  kind: "paragraph" | "heading" | "unordered-list" | "ordered-list" | "quote" | "code";
}

function parseInline(text: string): MarkdownSegment[] {
  const segments: MarkdownSegment[] = [];
  const pattern = /(\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|_[^_]+_|`[^`]+`)/g;
  let cursor = 0;

  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > cursor) segments.push({ text: text.slice(cursor, index) });

    const value = match[0];
    if (value.startsWith("**") || value.startsWith("__")) {
      segments.push({ text: value.slice(2, -2), bold: true });
    } else if (value.startsWith("`")) {
      segments.push({ text: value.slice(1, -1), code: true });
    } else {
      segments.push({ text: value.slice(1, -1), italic: true });
    }
    cursor = index + value.length;
  }

  if (cursor < text.length) segments.push({ text: text.slice(cursor) });
  return segments.length ? segments : [{ text }];
}

export function parseMarkdown(markdown: string): MarkdownLine[] {
  return markdown.replace(/\r/g, "").split("\n").map((line) => {
    const heading = line.match(/^#{1,6}\s+(.*)$/);
    if (heading) return { text: heading[1], segments: parseInline(heading[1]), kind: "heading" as const };

    const unordered = line.match(/^\s*[-*+]\s+(.*)$/);
    if (unordered) {
      return { text: `• ${unordered[1]}`, segments: [{ text: "• " }, ...parseInline(unordered[1])], kind: "unordered-list" as const };
    }

    const ordered = line.match(/^\s*(\d+)\.\s+(.*)$/);
    if (ordered) {
      return { text: `${ordered[1]}. ${ordered[2]}`, segments: [{ text: `${ordered[1]}. ` }, ...parseInline(ordered[2])], kind: "ordered-list" as const };
    }

    const quote = line.match(/^\s*>\s?(.*)$/);
    if (quote) return { text: quote[1], segments: parseInline(quote[1]), kind: "quote" as const };

    if (/^\s{0,3}```/.test(line)) return { text: "", segments: [{ text: "" }], kind: "code" as const };
    return { text: line, segments: parseInline(line), kind: "paragraph" as const };
  });
}

export function markdownToPlainText(markdown: string): string {
  return parseMarkdown(markdown)
    .map((line) => line.text)
    .map((text) => text
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/__([^_]+)__/g, "$1")
      .replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, "$1")
      .replace(/(^|[^_])_([^_]+)_/g, "$1$2")
      .replace(/`([^`]+)`/g, "$1"))
    .join("\n");
}
