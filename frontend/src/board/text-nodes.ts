import { t } from "../services/i18n";
import Konva from "konva";
import type { BoardElement } from "../models/domain";
import { markdownToPlainText, parseMarkdown, toggleTask, type MarkdownSegment } from "../services/markdown";
import { textMeasurer, wrapSegments } from "./text-layout";
import { type BoardContext, AUTO_TEXT_WIDTH, MIN_TEXT_WIDTH, cloneElement } from "./context";

/** Draws the Markdown of the text elements. */
export function createTextNodes(board: BoardContext) {
  const { stage, elements: renderedElements, fontFamily: boardFontFamily } = board;

  function estimateTextSize(text: string, width = 220, fontSize = 18): { width: number; height: number } {
    text = markdownToPlainText(text);
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) return { width, height: Math.max(72, text.split("\n").length * (fontSize * 1.25 + 8)) };

    context.font = `${fontSize}px Aptos, Segoe UI, sans-serif`;
    const lines = text.split("\n").flatMap((paragraph) => {
      if (!paragraph) return [""];
      const words = paragraph.split(/\s+/);
      const paragraphLines: string[] = [];
      let currentLine = "";

      words.forEach((word) => {
        const testLine = currentLine ? `${currentLine} ${word}` : word;
        if (context.measureText(testLine).width <= width - 16) {
          currentLine = testLine;
        } else {
          if (currentLine) paragraphLines.push(currentLine);
          currentLine = word;
        }
      });
      if (currentLine) paragraphLines.push(currentLine);
      return paragraphLines;
    });

    return {
      width,
      height: Math.max(72, lines.length * (fontSize * 1.25) + 16),
    };
  }

  /** A part of a text that acts on click instead of only selecting the text. */
  function makeClickable(node: Konva.Node, action: () => void): void {
    node.setAttr("clickable", true);
    node.on("click tap", (event) => {
      const { evt } = event;
      if ("button" in evt && (evt.button > 0 || evt.ctrlKey || evt.metaKey || evt.shiftKey)) return;
      if (!["select", "pan", "text"].includes(board.activeTool)) return;
      event.cancelBubble = true;
      action();
    });
    node.on("mouseenter", () => { stage.container().style.cursor = "pointer"; });
    node.on("mouseleave", () => { stage.container().style.cursor = ""; });
  }

  function createCheckbox(checked: boolean, fontSize: number, color: string, onToggle: () => void): Konva.Group {
    const size = fontSize * 0.85;
    const box = new Konva.Group();
    box.add(new Konva.Rect({
      width: size,
      height: size,
      cornerRadius: size * 0.18,
      stroke: color,
      strokeWidth: Math.max(1.5, fontSize / 12),
      // An invisible fill still makes the inside clickable.
      fill: "rgba(0, 0, 0, 0)",
    }));
    if (checked) {
      box.add(new Konva.Line({
        points: [size * 0.2, size * 0.52, size * 0.42, size * 0.74, size * 0.8, size * 0.28],
        stroke: color,
        strokeWidth: Math.max(2, fontSize / 9),
        lineCap: "round",
        lineJoin: "round",
      }));
    }
    makeClickable(box, onToggle);
    return box;
  }

  /** Widest a text may draw before wrapping: the width chosen by hand, or the automatic limit. */
  function textWrapWidth(element: BoardElement): number {
    return element.content.fixedWidth === true ? Math.max(MIN_TEXT_WIDTH, element.width) : AUTO_TEXT_WIDTH;
  }

  /** Draws the Markdown of a text element; the box follows the content unless its width was chosen. */
  function fillTextGroup(group: Konva.Group, element: BoardElement): void {
    const markdownText = String(element.content.text ?? t("tools.text"));
    const baseFontSize = Number(element.content.fontSize ?? 18);
    const textColor = String(element.content.color ?? (board.darkTheme ? "#f7f8f4" : "#1d2520"));
    const textBold = element.content.bold === true;
    const textItalic = element.content.italic === true;
    const textFont = String(element.content.fontFamily || boardFontFamily);
    const wrapWidth = textWrapWidth(element);
    let contentRight = 8;
    group.destroyChildren();
    // Makes the whole box clickable and gives the resize handles the chosen width.
    const background = new Konva.Rect({ fill: "rgba(0, 0, 0, 0)" });
    group.add(background);
    let cursorY = 4;

    parseMarkdown(markdownText).forEach((line, lineIndex) => {
      const isHeading = line.kind === "heading";
      const fontSize = isHeading ? baseFontSize * 1.55 : baseFontSize;
      const lineHeight = fontSize * 1.35;
      const measure = textMeasurer(textFont, fontSize);
      const styleOf = (segment: MarkdownSegment): string => {
        const bold = segment.bold || isHeading || textBold;
        const italic = textItalic || segment.italic;
        return bold ? italic ? "bold italic" : "bold" : italic ? "italic" : "normal";
      };
      let left = 8;
      const done = line.kind === "task" && line.checked === true;

      if (line.kind === "task") {
        const box = createCheckbox(done, fontSize, textColor, () => {
          const before = cloneElement(element);
          element.content = { ...element.content, text: toggleTask(markdownText, lineIndex) };
          board.store.rerenderObjectElement(element, before);
        });
        box.position({ x: left, y: cursorY + fontSize * 0.08 });
        group.add(box);
        left += fontSize * 1.25;
        contentRight = Math.max(contentRight, left);
      }

      let segments = line.segments.map((segment) => {
        const target = segment.ref && segment.ref !== element.id && renderedElements.has(segment.ref) ? segment.ref : null;
        // A mention without a label is read as the name of what it points to.
        return target && segment.text === `#${target}` ? { ...segment, text: board.store.elementLabel(renderedElements.get(target)!) } : segment;
      });
      // Wrapped list items continue under their text, not under the marker.
      let indent = left;
      if (line.kind === "unordered-list" || line.kind === "ordered-list") {
        const [marker, ...rest] = segments;
        group.add(new Konva.Text({ x: left, y: cursorY, text: marker.text, fontSize, fontStyle: styleOf(marker), fontFamily: textFont, fill: textColor }));
        indent += measure(marker.text, styleOf(marker));
        contentRight = Math.max(contentRight, indent);
        segments = rest;
      }

      const { runs, rows } = wrapSegments(segments, indent, wrapWidth - 8, (piece, segment) => measure(piece, styleOf(segment)));
      runs.forEach((run) => {
        const { ref } = run.segment;
        const target = ref && ref !== element.id && renderedElements.has(ref) ? ref : null;
        const textNode = new Konva.Text({
          x: run.x,
          y: cursorY + run.row * lineHeight,
          text: run.text,
          fontSize,
          fontStyle: styleOf(run.segment),
          fontFamily: textFont,
          fill: target ? (board.darkTheme ? "#8ab4f8" : "#1a56b0") : textColor,
          textDecoration: target ? "underline" : done ? "line-through" : "",
          opacity: done ? 0.6 : 1,
        });
        if (target) makeClickable(textNode, () => board.view.goToElement(target));
        group.add(textNode);
        contentRight = Math.max(contentRight, run.x + measure(run.text, styleOf(run.segment)));
      });
      cursorY += rows * lineHeight;
    });

    const width = element.content.fixedWidth === true ? wrapWidth : Math.ceil(contentRight) + 8;
    element.width = width;
    element.height = cursorY;
    background.size({ width, height: cursorY });
    group.width(width);
    group.height(cursorY);
  }

  return { estimateTextSize, makeClickable, textWrapWidth, fillTextGroup };
}
