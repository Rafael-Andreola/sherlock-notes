import Konva from "konva";
import type { MarkdownSegment } from "../services/markdown";

/** A piece of a segment that stays on one line. */
export interface Run {
  segment: MarkdownSegment;
  text: string;
  x: number;
  /** Visual line inside the Markdown line, from zero. */
  row: number;
}

/**
 * Breaks the segments of a Markdown line into visual lines no wider than `right`, between words, or
 * inside a word that does not fit a whole line. Continuation lines start at `left`.
 */
export function wrapSegments(
  segments: MarkdownSegment[],
  left: number,
  right: number,
  measure: (text: string, segment: MarkdownSegment) => number,
): { runs: Run[]; rows: number } {
  const runs: Run[] = [];
  let x = left;
  let row = 0;
  let run: Run | null = null;

  const breakLine = (): void => {
    row += 1;
    x = left;
    run = null;
  };
  const add = (segment: MarkdownSegment, text: string): void => {
    if (run?.segment === segment) run.text += text;
    else {
      run = { segment, text, x, row };
      runs.push(run);
    }
    x = run.x + measure(run.text, segment);
  };

  for (const segment of segments) {
    run = null;
    for (const word of segment.text.match(/\s+|\S+/g) ?? []) {
      const blank = /^\s/.test(word);
      if (x + measure(word, segment) <= right) add(segment, word);
      else if (blank) breakLine(); // The space that would start the next line is dropped.
      else {
        if (x > left) breakLine();
        for (const letter of word) {
          if (x > left && x + measure(letter, segment) > right) breakLine();
          add(segment, letter);
        }
      }
    }
  }
  return { runs, rows: row + 1 };
}

/** Width of a piece of text with the given font, as the canvas will draw it. */
export function textMeasurer(fontFamily: string, fontSize: number): (text: string, fontStyle: string) => number {
  const probes = new Map<string, Konva.Text>();
  return (text, fontStyle) => {
    let probe = probes.get(fontStyle);
    if (!probe) {
      probe = new Konva.Text({ fontFamily, fontSize, fontStyle });
      probes.set(fontStyle, probe);
    }
    return probe.measureSize(text).width;
  };
}
