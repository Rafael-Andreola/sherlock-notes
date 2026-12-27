import { isString } from "./pins";
import { msg, type MessageKey } from "../services/i18n";
import type { BoardElement } from "../models/domain";
import { frameTitle, isFrame } from "./frames";
import { markdownToPlainText, parseMarkdown } from "../services/markdown";

/** A board object found by the search, with the matched words apart so they can be marked. */
export interface SearchResult {
  id: string;
  kind: MessageKey;
  before: string;
  match: string;
  after: string;
}

/** Asked by the search panel and answered by the board, which owns the elements. */
export interface SearchRequest {
  query: string;
  results: SearchResult[];
}

/** A text that has a link to another object, with what it says on one line. */
export interface Backlink {
  id: string;
  text: string;
}

/** Characters shown before and after the match. */
const CONTEXT = 30;

/** Lower case without accents, keeping where each character came from. */
function fold(text: string): { folded: string; positions: number[] } {
  let folded = "";
  const positions: number[] = [];
  for (let index = 0; index < text.length; index += 1) {
    const plain = text[index].normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    for (const char of plain) {
      folded += char;
      positions.push(index);
    }
  }
  return { folded, positions };
}

const oneLine = (text: string): string => text.normalize("NFC").replace(/\s+/g, " ").trim();

/** The words an element shows: a text, the title of a frame, or the label and caption of an image. */
function searchableFields(element: BoardElement, labelOf: (id: string) => string | null): { kind: MessageKey; text: string }[] {
  const { content } = element;
  if (isString(element)) return [{ kind: msg("kinds.string"), text: String(content.label ?? "") }];
  if (isFrame(element)) return [{ kind: msg("tools.frame"), text: frameTitle(element) }];
  if (element.type === "text") {
    // A bare mention is read on the board as the name of what it points to.
    const shown = markdownToPlainText(String(content.text ?? ""))
      .replace(/#([A-Za-z0-9_-]{16,36})/g, (mention, id: string) => labelOf(id) ?? mention);
    return [{ kind: msg("tools.text"), text: shown }];
  }
  if (element.type === "image") {
    return [
      { kind: msg("search.imageLabel"), text: String(content.label ?? "") },
      { kind: msg("search.imageCaption"), text: String(content.caption ?? "") },
    ];
  }
  return [];
}

/** One result per object, in reading order: top to bottom, then left to right. */
export function searchElements(
  elements: Iterable<BoardElement>,
  query: string,
  labelOf: (id: string) => string | null,
): SearchResult[] {
  const wanted = fold(oneLine(query)).folded;
  if (!wanted) return [];

  return [...elements]
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .flatMap((element) => {
      for (const field of searchableFields(element, labelOf)) {
        const text = oneLine(field.text);
        const { folded, positions } = fold(text);
        const found = folded.indexOf(wanted);
        if (found < 0) continue;

        const start = positions[found];
        const end = positions[found + wanted.length - 1] + 1;
        return [{
          id: element.id,
          kind: field.kind,
          before: `${start > CONTEXT ? "…" : ""}${text.slice(Math.max(0, start - CONTEXT), start)}`,
          match: text.slice(start, end),
          after: `${text.slice(end, end + CONTEXT)}${end + CONTEXT < text.length ? "…" : ""}`,
        }];
      }
      return [];
    });
}

/** The texts with a "#id" link to the element, in reading order. */
export function textsPointingTo(
  elements: Iterable<BoardElement>,
  targetId: string,
  labelOf: (id: string) => string | null,
): Backlink[] {
  return [...elements]
    .filter((element) => element.type === "text" && element.id !== targetId
      && parseMarkdown(String(element.content.text ?? "")).some((line) => line.segments.some(({ ref }) => ref === targetId)))
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map((element) => ({ id: element.id, text: oneLine(searchableFields(element, labelOf)[0].text) }));
}
