import { language, msg, t, type MessageKey } from "../services/i18n";
import Konva from "konva";
import { createApp, h, shallowRef, type App, watch } from "vue";
import ObjectContextToolbar from "../components/ObjectContextToolbar.vue";
import type { AuthData, Board, BoardElement, ObjectAction } from "../models/domain";
import { apiRequest } from "../services/api";
import { boardFontsReady } from "../services/fonts";
import { createPinLayer, isPinOrString, isString, withDependents, tiedByStrings, type PinLayer } from "./pins";
import { createSelection, type Selection } from "./selection";
import { createPhoto, layoutPhoto, type PhotoStyle } from "./photo";
import { openCaptionEditor } from "./caption-editor";
import { attachAutoPan } from "./auto-pan";
import { CLICK_SLOP, attachMiddlePan, trackPresses } from "./pointer";
import { acceptImageDrop, type PlacedImage } from "./file-drop";
import { CAPTURE_TYPE, PLACE_EVENT, inboxBridge, type Capture } from "../services/inbox";
import { FRAME_FONT_SIZE, MIN_FRAME_SIDE, carriedByFrames, frameTitle, isFrame, layoutFrame, orderFrames, type FrameElement } from "./frames";
import { createFrameContents, type FrameContents } from "./frame-resize";
import { announceTool, toolForKey } from "./shortcuts";
import { openTextEditor } from "./text-editor";
import { drawingContent } from "./drawing-prefs";
import { exportBoard, type Area, type BoardExportFormat } from "./export";
import { searchElements, textsPointingTo, type SearchRequest } from "./search";
import { textContent, textPrefs } from "./text-prefs";
import { reshape, shapeContent, shapePrefs, type ShapeKind } from "./shape-prefs";
import { adoptStoredImage, attachLongPress, boardFont, defaultColors, createShapeNode, isDarkTheme } from "./nodes";
import { markdownToPlainText, parseMarkdown, toggleTask, type MarkdownSegment } from "../services/markdown";
import { textMeasurer, wrapSegments } from "./text-layout";
import { alertDialog, promptDialog } from "../services/dialog";
import ObjectMenu from "../components/ObjectMenu.vue";

const MIN_TEXT_WIDTH = 80;
/** Longest text taken from the clipboard, the same as a capture keeps. */
const MAX_PASTED_TEXT = 5000;
const ARROW_KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
/** Until resized by hand, a text box is as wide as its content, up to this. */
const AUTO_TEXT_WIDTH = 320;
const CORNER_ANCHORS = ["top-left", "top-right", "bottom-left", "bottom-right"];
/** Tools that create where the board is pressed; a drag sets the size. */
const PLACING_TOOLS = ["text", "shape", "frame"];
/** Clipboard entry that stands for objects copied on the board. */
const BOARD_COPY_TYPE = "application/x-sherlock-board";

const boardThemeCallbacks = new Set<(dark: boolean) => void>();

export function setBoardTheme(dark: boolean): void {
  boardThemeCallbacks.forEach((callback) => callback(dark));
}

/** Returns a function that releases the board and its global listeners. */
export async function initializeBoard(auth: AuthData): Promise<(() => void) | undefined> {
  const stageContainer = document.querySelector<HTMLDivElement>("#board-stage");
  if (!stageContainer) return;

  const board = await apiRequest<Board>(`/api/board?session_id=${auth.session.id}`, {
    headers: { Authorization: `Bearer ${auth.token}` },
  }).catch(() => null);
  await boardFontsReady;

  if (!board) {
    stageContainer.textContent = t("board.loadFailed");
    return;
  }

  const stage = new Konva.Stage({
    container: stageContainer,
    width: stageContainer.clientWidth,
    height: stageContainer.clientHeight,
  });
  const layer = new Konva.Layer();
  stage.add(layer);
  // A frame, shape or text being sized, a freehand line, an area selection or a string being pulled.
  const stopAutoPan = attachAutoPan(stage, () =>
    Boolean(draft?.dragged) || drawingLine !== null || selection.isMarqueeActive() || pins.isLinking());
  const stopMiddlePan = attachMiddlePan(stage);
  const presses = trackPresses(stage);

  const transformer = new Konva.Transformer({
    rotateEnabled: true,
    keepRatio: false,
    enabledAnchors: CORNER_ANCHORS,
    borderStroke: "#5f806f",
    borderStrokeWidth: 1.5,
    borderDash: [6, 4],
    anchorFill: "#ffffff",
    anchorStroke: "#3f6654",
    anchorStrokeWidth: 1.5,
    anchorSize: 10,
    anchorCornerRadius: 3,
    padding: 4,
    rotateAnchorOffset: 28,
  });
  layer.add(transformer);

  let activeTool = "select";
  let drawingLine: Konva.Line | null = null;
  /** What a placing tool is drawing, from the press to the release. */
  let draft: { tool: string; start: Konva.Vector2d; screen: Konva.Vector2d; dragged: boolean; preview: Konva.Shape } | null = null;
  let panStart: { screenX: number; screenY: number; stageX: number; stageY: number } | null = null;
  const headers = { Authorization: `Bearer ${auth.token}` };
  const renderedElements = new Map<string, BoardElement>();
  const renderedNodes = new Map<string, Konva.Node>();
  let boardClipboard: BoardElement[] = [];
  let boardPasteOffset = 24;
  /** Written to the system clipboard on copy, to tell that nothing was copied since. */
  let boardCopyMark = "";
  const persistenceQueues = new Map<string, Promise<void>>();
  const pendingPersistence = new Map<string, BoardElement>();

  const listeners = new AbortController();
  window.addEventListener("board-go-to", (event) => goToElement((event as CustomEvent<string>).detail), { signal: listeners.signal });

  // `captureId` marks the placement of a capture, so undoing it brings the capture back to the inbox.
  type UndoAction =
    | { kind: "create"; elementIds: string[]; captureId?: string }
    | { kind: "delete"; elements: BoardElement[]; captureId?: string }
    | { kind: "update"; befores: BoardElement[] };

  const undoStack: UndoAction[] = [];
  const redoStack: UndoAction[] = [];

  function cloneElement(element: BoardElement): BoardElement {
    return {
      ...element,
      content: JSON.parse(JSON.stringify(element.content)) as Record<string, unknown>,
    };
  }

  function pushUndo(action: UndoAction): void {
    // A new change starts another path; what was undone can no longer be redone.
    redoStack.length = 0;
    undoStack.push(action);
    if (undoStack.length > 50) undoStack.shift();
  }

  let openUpdates: BoardElement[] | null = null;

  /** Changes made in the same tick, such as a group move, are undone together. */
  function recordUpdate(before: BoardElement): void {
    if (!openUpdates) {
      openUpdates = [];
      pushUndo({ kind: "update", befores: openUpdates });
      queueMicrotask(() => { openUpdates = null; });
    }
    openUpdates.push(before);
  }

  /** Puts the items on screen in the order of their layers, which is how the board opens. */
  function restack(): void {
    [...renderedNodes]
      .sort(([a, first], [b, second]) =>
        (renderedElements.get(a)!.z_index - renderedElements.get(b)!.z_index) || (first.zIndex() - second.zIndex()))
      .forEach(([, node]) => node.moveToTop());
    orderFrames(layer);
    layer.batchDraw();
  }

  /** Brings the items in front of all the others or sends them behind, keeping their order among themselves. */
  function moveInStack(ids: string[], toFront: boolean): void {
    // Frames always stay behind, and pins and strings always on top.
    const stack = [...renderedElements.values()]
      .filter((element) => !isFrame(element) && !isPinOrString(element) && renderedNodes.has(element.id))
      .sort((a, b) => renderedNodes.get(a.id)!.zIndex() - renderedNodes.get(b.id)!.zIndex());
    const moving = stack.filter((element) => ids.includes(element.id));
    const there = toFront ? stack.slice(-moving.length) : stack.slice(0, moving.length);
    if (moving.length === 0 || moving.every((element) => there.includes(element))) return;
    const layers = stack.map((element) => element.z_index);
    const base = toFront ? Math.max(...layers) + 1 : Math.min(...layers) - moving.length;
    moving.forEach((element, index) => changeElement(element, { z_index: base + index }));
    restack();
  }

  function getNodeCenter(node: Konva.Node): { x: number; y: number } {
    const rect = node.getClientRect({ relativeTo: layer });
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  }

  function getBoundaryPoint(node: Konva.Node, toward: { x: number; y: number }): { x: number; y: number } {
    const rect = node.getClientRect({ relativeTo: layer });
    const center = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    const dx = toward.x - center.x;
    const dy = toward.y - center.y;

    if (Math.abs(dx) >= Math.abs(dy)) {
      return { x: dx >= 0 ? rect.x + rect.width : rect.x, y: center.y };
    }
    return { x: center.x, y: dy >= 0 ? rect.y + rect.height : rect.y };
  }

  function getArrowEndpoint(node: Konva.Node, opposite: { x: number; y: number }): { x: number; y: number } {
    return getBoundaryPoint(node, opposite);
  }

  function select(id: string | null): void {
    selection.set(id ? [id] : []);
  }

  function addElement(element: BoardElement): void {
    renderedElements.set(element.id, element);
    if (isPinOrString(element)) pins.render();
    else renderElement(element);
    layer.draw();
    updateEmptyHint();
  }

  function updateEmptyHint(): void {
    const hint = document.querySelector<HTMLElement>("#board-empty");
    if (hint) hint.hidden = renderedElements.size > 0;
  }

  /** Draws the element again in the same stacking position. */
  function redrawElement(element: BoardElement): void {
    const existing = renderedNodes.get(element.id);
    if (existing) {
      const zIndex = existing.zIndex();
      existing.destroy();
      renderElement(element).zIndex(zIndex);
      orderFrames(layer);
    }
    pins.render();
    selection.refresh();
  }

  async function rechangeElement(elementId: string): Promise<BoardElement[]> {
    const removed = withDependents(renderedElements.values(), elementId);
    if (removed.length === 0) return [];
    // Queued saves of removed elements would fail.
    removed.forEach(({ id }) => pendingPersistence.delete(id));
    await apiRequest<void>(`/api/board/elements/${elementId}?session_id=${auth.session.id}`, {
      method: "DELETE",
      headers,
    });
    removed.forEach(({ id }) => {
      renderedNodes.get(id)?.destroy();
      renderedNodes.delete(id);
      renderedElements.delete(id);
    });
    updateEmptyHint();
    return removed.map(cloneElement);
  }

  async function deleteElements(elementIds: string[]): Promise<void> {
    const removed: BoardElement[] = [];
    try {
      // An element may already be gone together with an earlier one.
      for (const id of elementIds) removed.push(...await rechangeElement(id));
    } finally {
      if (removed.length > 0) pushUndo({ kind: "delete", elements: removed.sort((a, b) => a.z_index - b.z_index) });
      pins.render();
      select(null);
    }
  }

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

  function getCanvasPosition(): { x: number; y: number } | null {
    const position = stage.getRelativePointerPosition();
    return position ? { x: position.x, y: position.y } : null;
  }

  async function persistElement(element: BoardElement): Promise<void> {
    pendingPersistence.set(element.id, cloneElement(element));

    const existingQueue = persistenceQueues.get(element.id) ?? Promise.resolve();
    const queue = existingQueue.catch(() => undefined).then(async () => {
      try {
        const latest = pendingPersistence.get(element.id);
        if (!latest) return;

        const updated = await apiRequest<BoardElement>(
          `/api/board/elements/${latest.id}?session_id=${auth.session.id}`,
          {
            method: "PATCH",
            headers,
            body: JSON.stringify({
              version: Math.max(latest.version, element.version),
              x: latest.x,
              y: latest.y,
              width: latest.width,
              height: latest.height,
              rotation: latest.rotation,
              z_index: latest.z_index,
              content: latest.content,
            }),
          },
        );
        adoptStoredImage(element, updated);
        adoptStoredImage(latest, updated);
        latest.version = updated.version;
        latest.updated_at = updated.updated_at;
        element.version = updated.version;
        element.updated_at = updated.updated_at;
        if (pendingPersistence.get(element.id) === latest) {
          pendingPersistence.delete(element.id);
        }
      } catch (error) {
        await new Promise((resolve) => window.setTimeout(resolve, 80));
        const latest = pendingPersistence.get(element.id);
        if (latest) {
          try {
            const refreshed = await apiRequest<BoardElement>(`/api/board/elements/${latest.id}?session_id=${auth.session.id}`, {
              headers,
            });
            latest.version = refreshed.version;
            latest.updated_at = refreshed.updated_at;
            const retried = await apiRequest<BoardElement>(
              `/api/board/elements/${latest.id}?session_id=${auth.session.id}`,
              {
                method: "PATCH",
                headers,
                body: JSON.stringify({
                  version: latest.version,
                  x: latest.x,
                  y: latest.y,
                  width: latest.width,
                  height: latest.height,
                  rotation: latest.rotation,
                  z_index: latest.z_index,
                  content: latest.content,
                }),
              },
            );
            adoptStoredImage(element, retried);
            element.version = retried.version;
            element.updated_at = retried.updated_at;
            pendingPersistence.delete(element.id);
          } catch (retryError) {
            void alertDialog(retryError instanceof Error ? retryError.message : t("errors.saveConflict"));
          }
        }
      }
    });

    persistenceQueues.set(element.id, queue);
  }

  function photoStyle(): PhotoStyle {
    return { fontFamily: boardFontFamily, dark: darkTheme };
  }

  function editCaption(element: BoardElement): void {
    const node = renderedNodes.get(element.id);
    const container = stage.container().parentElement;
    if (!node || !container) return;
    // A first caption takes the font chosen for the next texts.
    const fontFamily = !element.content.caption && !element.content.fontFamily ? textPrefs.fontFamily : "";
    openCaptionEditor({
      group: node as Konva.Group,
      element,
      style: { ...photoStyle(), ...(fontFamily ? { fontFamily } : {}) },
      container,
      onSave: (caption) => {
        changeElement(element, { content: { ...element.content, caption, ...(fontFamily ? { fontFamily } : {}) } });
        refreshMentions();
        selection.refresh();
      },
    });
  }

  function editText(element: BoardElement): void {
    const node = renderedNodes.get(element.id);
    if (!node) return;
    const fontSize = Number(element.content.fontSize ?? 18);
    // Without the handles around it, the editor's outline shows that the text can be typed in.
    select(null);
    openTextEditor(String(element.content.text ?? ""), node.getAbsolutePosition(), (text) => {
      if (!text.trim() || text.trim() === String(element.content.text ?? "").trim()) return;
      const before = cloneElement(element);
      element.content = { ...element.content, text: text.trim() };
      element.height = estimateTextSize(text.trim(), element.width, fontSize).height;
      rerenderObjectElement(element, before);
    }, null, {
      transform: node.getAbsoluteTransform().getMatrix(),
      offset: { x: 8, y: 4 },
      fontSize,
      lineHeight: 1.35,
      width: textWrapWidth(element) - 16,
      fontFamily: String(element.content.fontFamily || boardFontFamily),
      color: String(element.content.color ?? (darkTheme ? "#f7f8f4" : "#1d2520")),
      bold: element.content.bold === true,
      italic: element.content.italic === true,
      node,
    });
  }

  /** A part of a text that acts on click instead of only selecting the text. */
  function makeClickable(node: Konva.Node, action: () => void): void {
    node.setAttr("clickable", true);
    node.on("click tap", (event) => {
      const { evt } = event;
      if ("button" in evt && (evt.button > 0 || evt.ctrlKey || evt.metaKey || evt.shiftKey)) return;
      if (!["select", "pan", "text"].includes(activeTool)) return;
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
    const textColor = String(element.content.color ?? (darkTheme ? "#f7f8f4" : "#1d2520"));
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
          rerenderObjectElement(element, before);
        });
        box.position({ x: left, y: cursorY + fontSize * 0.08 });
        group.add(box);
        left += fontSize * 1.25;
        contentRight = Math.max(contentRight, left);
      }

      let segments = line.segments.map((segment) => {
        const target = segment.ref && segment.ref !== element.id && renderedElements.has(segment.ref) ? segment.ref : null;
        // A mention without a label is read as the name of what it points to.
        return target && segment.text === `#${target}` ? { ...segment, text: elementLabel(renderedElements.get(target)!) } : segment;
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
          fill: target ? (darkTheme ? "#8ab4f8" : "#1a56b0") : textColor,
          textDecoration: target ? "underline" : done ? "line-through" : "",
          opacity: done ? 0.6 : 1,
        });
        if (target) makeClickable(textNode, () => goToElement(target));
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

  /** Stores a scale in the element's size and redraws its node at that size. */
  function applyScale(element: BoardElement, node: Konva.Node, scaleX: number, scaleY: number): void {
    element.width = Math.max(1, element.width * scaleX);
    element.height = Math.max(1, element.height * scaleY);

    if (node instanceof Konva.Text) {
      node.width(element.width);
      node.height(element.height);
    } else if (element.type === "image") {
      layoutPhoto(node as unknown as Konva.Group, element, photoStyle());
    } else if (node instanceof Konva.Arrow) {
      const signX = element.content.sign_x === -1 ? -1 : 1;
      const signY = element.content.sign_y === -1 ? -1 : 1;
      node.points([0, 0, element.width * signX, element.height * signY]);
    } else if (node instanceof Konva.Circle) {
      node.radius(Math.max(12, Math.max(element.width, element.height) / 2));
    } else if (node instanceof Konva.Line) {
      node.points(node.points().map((value, index) => index % 2 === 0 ? value * scaleX : value * scaleY));
      // Kept with the element, or the next redraw would bring back the old size.
      element.content = { ...element.content, points: node.points() };
    } else if (node instanceof Konva.Rect) {
      node.width(element.width);
      node.height(element.height);
    }
  }

  /** What a frame held when its resize began, to be resized along with it. */
  function frameContents(frame: BoardElement): FrameContents {
    const resizedByHand = new Set(transformer.nodes().map((node) => node.name()));
    const boxOf = (element: BoardElement) =>
      renderedNodes.get(element.id)?.getClientRect({ relativeTo: stage, skipShadow: true }) ?? null;
    const inside = carriedByFrames(renderedElements.values(), new Set([frame.id]), boxOf)
      .filter((id) => !resizedByHand.has(id))
      .flatMap((id) => renderedElements.get(id) ?? []);
    return createFrameContents<BoardElement>({
      frame,
      inside,
      elements: renderedElements.values(),
      getNode: (id) => renderedNodes.get(id),
      boxOf,
      maxAutoTextWidth: AUTO_TEXT_WIDTH,
      clone: cloneElement,
      redraw: (element, node, scaleX, scaleY) => {
        if (element.type === "text") {
          fillTextGroup(node as unknown as Konva.Group, element);
        } else if (isFrame(element)) {
          element.width *= scaleX;
          element.height *= scaleY;
          layoutFrame(node as unknown as Konva.Group, element as FrameElement, boardFontFamily, darkTheme);
        } else {
          applyScale(element, node, scaleX, scaleY);
        }
        node.scale({ x: 1, y: 1 });
      },
      onChange: (element, before) => {
        recordUpdate(before);
        void persistElement(element);
      },
    });
  }

  function renderElement(element: BoardElement): Konva.Node {
    let node: Konva.Shape;

    if (element.type === "image") {
      node = createPhoto(element, photoStyle()) as unknown as Konva.Shape;
    } else if (element.type === "text") {
      const group = new Konva.Group();
      fillTextGroup(group, element);
      node = group as unknown as Konva.Shape;
    } else if (element.type === "arrow") {
      const signX = element.content.sign_x === -1 ? -1 : 1;
      const signY = element.content.sign_y === -1 ? -1 : 1;
      node = new Konva.Arrow({
        points: [0, 0, element.width * signX, element.height * signY],
        pointerLength: 12,
        pointerWidth: 12,
        fill: String(element.content.color ?? (darkTheme ? "#a8c1b2" : "#3f6654")),
        stroke: String(element.content.color ?? (darkTheme ? "#a8c1b2" : "#3f6654")),
        strokeWidth: Number(element.content.strokeWidth ?? 3),
      });
    } else if (isFrame(element)) {
      const group = new Konva.Group();
      layoutFrame(group, element, boardFontFamily, darkTheme);
      node = group as unknown as Konva.Shape;
    } else {
      node = createShapeNode(element, darkTheme);
    }

    node.setAttrs({
      x: element.x,
      y: element.y,
      rotation: element.rotation,
      draggable: true,
      name: element.id,
    });

    renderedNodes.set(element.id, node);

    let dragBefore: BoardElement | null = null;
    let transformBefore: BoardElement | null = null;
    let contents: FrameContents | null = null;

    node.on("click tap", (event) => {
      if (activeTool !== "pin" && activeTool !== "string") selection.click(element.id, event.evt);
    });

    node.on("contextmenu", (event) => {
      event.evt.preventDefault();
      event.cancelBubble = true;
      openObjectContextMenu(element, event.evt.clientX, event.evt.clientY);
    });

    attachLongPress(node, (clientX, clientY) => openObjectContextMenu(element, clientX, clientY));

    node.on("dragstart", () => {
      if (!selection.beginDrag(element.id)) dragBefore = cloneElement(element);
    });

    node.on("dragmove", () => {
      if (selection.moveDrag()) return;
      element.x = node.x();
      element.y = node.y();
      refreshLinkedArrows(false);
      pins.refresh();
    });

    node.on("dragend", () => {
      if (selection.endDrag() || !dragBefore) return;
      element.x = node.x();
      element.y = node.y();
      if (dragBefore.x !== element.x || dragBefore.y !== element.y) recordUpdate(dragBefore);
      refreshLinkedArrows();
      void persistElement(element);
      dragBefore = null;
    });

    node.on("transformstart", () => {
      transformBefore = cloneElement(element);
      contents = isFrame(element) ? frameContents(element as BoardElement) : null;
    });

    node.on("transform", () => {
      // Resizing a text reflows it instead of stretching the letters.
      if (element.type === "text" && (node.scaleX() !== 1 || node.scaleY() !== 1)) {
        element.width = Math.max(MIN_TEXT_WIDTH, element.width * node.scaleX());
        node.scale({ x: 1, y: 1 });
        element.content = { ...element.content, fixedWidth: true };
        fillTextGroup(node as unknown as Konva.Group, element);
      }
      // A frame is drawn again at the new size, so its title keeps its size.
      if (isFrame(element) && (node.scaleX() !== 1 || node.scaleY() !== 1)) {
        element.width = Math.max(MIN_FRAME_SIDE, element.width * node.scaleX());
        element.height = Math.max(MIN_FRAME_SIDE, element.height * node.scaleY());
        node.scale({ x: 1, y: 1 });
        layoutFrame(node as unknown as Konva.Group, element, boardFontFamily, darkTheme);
      }
      if (contents) {
        contents.preview({ x: node.x(), y: node.y(), width: element.width, height: element.height });
        refreshLinkedArrows(false);
      }
      pins.refresh();
    });

    node.on("transformend", () => {
      const scaleX = node.scaleX();
      const scaleY = node.scaleY();
      element.x = node.x();
      element.y = node.y();
      element.rotation = node.rotation();
      applyScale(element, node, scaleX, scaleY);

      node.scaleX(1);
      node.scaleY(1);
      if (transformBefore) {
        const changed = transformBefore.x !== element.x
          || transformBefore.y !== element.y
          || transformBefore.width !== element.width
          || transformBefore.height !== element.height
          || transformBefore.rotation !== element.rotation;
        if (changed) recordUpdate(transformBefore);
      }
      // In the same tick as the frame, so that one undo brings everything back.
      contents?.commit();
      contents = null;
      refreshLinkedArrows();
      pins.refresh();
      void persistElement(element);
      transformBefore = null;
      orderFrames(layer);
      layer.draw();
    });

    layer.add(node);
    if (isFrame(element)) orderFrames(layer);
    return node;
  }

  let darkTheme = isDarkTheme();
  const boardFontFamily = boardFont();

  const pins: PinLayer = createPinLayer<BoardElement>({
    stage,
    itemLayer: layer,
    editable: true,
    getElements: () => renderedElements.values(),
    getItemNode: (id) => renderedNodes.get(id),
    labelStyle: (element) => ({
      fontFamily: String(element.content.fontFamily || boardFontFamily),
      color: defaultColors(darkTheme).ink,
    }),
    onCreate: (payload) => void createElement(payload),
    onSelect: (element, event) => selection.click(element.id, event),
    onDragStart: (element) => selection.beginDrag(element.id),
    onDragMove: () => selection.moveDrag(),
    onDragEnd: () => selection.endDrag(),
    onMove: (element, change) => {
      changeElement(element, change);
      pins.refresh();
    },
    onContextMenu: openObjectContextMenu,
  });

  const selection: Selection = createSelection<BoardElement>({
    stage,
    itemLayer: layer,
    transformer,
    isActive: () => activeTool === "select",
    getElements: () => renderedElements.values(),
    getItemNode: (id) => renderedNodes.get(id),
    getPinNode: (id) => pins.getPinNode(id),
    attachmentAt: (screen) => pins.attachmentAt(screen),
    onChange: (ids) => {
      pins.setSelected(ids);
      // A lone text only changes width: its height follows the content.
      const only = ids.size === 1 ? renderedElements.get([...ids][0]) : undefined;
      transformer.enabledAnchors(only?.type === "text" ? ["middle-left", "middle-right"] : CORNER_ANCHORS);
      // What a frame holds is found by its straight sides, so frames do not rotate.
      transformer.rotateEnabled(![...ids].some((id) => {
        const element = renderedElements.get(id);
        return element !== undefined && isFrame(element);
      }));
      showSelectionBar(ids);
    },
    onDrag: (done) => {
      refreshLinkedArrows(done);
      pins.refresh();
    },
    onMove: changeElement,
    carried: (ids) => carriedByFrames(renderedElements.values(), ids, (element) =>
      renderedNodes.get(element.id)?.getClientRect({ relativeTo: stage, skipShadow: true }) ?? null),
    onlyWhole: isFrame,
  });

  function changeElement(element: BoardElement, change: Partial<BoardElement>): void {
    recordUpdate(cloneElement(element));
    Object.assign(element, change);
    void persistElement(element);
  }

  board.elements.forEach((element) => renderedElements.set(element.id, element));
  board.elements.forEach((element) => {
    if (!isPinOrString(element)) renderElement(element);
  });
  pins.render();
  updateEmptyHint();

  const applyBoardTheme = (dark: boolean): void => {
    darkTheme = dark;
    transformer.borderStroke(dark ? "#a8c1b2" : "#5f806f");
    transformer.anchorStroke(dark ? "#a8c1b2" : "#3f6654");
    transformer.anchorFill(dark ? "#202720" : "#ffffff");
    renderedNodes.forEach((node, elementId) => {
      const element = renderedElements.get(elementId);
      if (!element) return;
      const zIndex = node.zIndex();
      node.destroy();
      renderElement(element).zIndex(zIndex);
    });
    orderFrames(layer);
    refreshLinkedArrows();
    pins.refresh();
    selection.refresh();
  };

  boardThemeCallbacks.add(applyBoardTheme);

  /** Arrows that followed an item and are not saved yet. */
  const movedArrows = new Set<string>();

  function updateLinkedArrow(element: BoardElement, node: Konva.Node): void {
    const geometry = (): string => [element.x, element.y, element.width, element.height, element.content.sign_x, element.content.sign_y].join();
    const before = geometry();
    const fromId = typeof element.content.from_id === "string" ? element.content.from_id : null;
    const toId = typeof element.content.to_id === "string" ? element.content.to_id : null;
    const fromNode = fromId ? renderedNodes.get(fromId) : null;
    const toNode = toId ? renderedNodes.get(toId) : null;

    const existingSignX = element.content.sign_x === -1 ? -1 : 1;
    const existingSignY = element.content.sign_y === -1 ? -1 : 1;
    let start: { x: number; y: number } | null = { x: element.x, y: element.y };
    let end: { x: number; y: number } | null = {
      x: element.x + element.width * existingSignX,
      y: element.y + element.height * existingSignY,
    };

    if (fromNode) {
      const targetCenter = toNode ? getNodeCenter(toNode) : getNodeCenter(fromNode);
      start = getArrowEndpoint(fromNode, targetCenter);
    }
    if (toNode) {
      const sourceCenter = fromNode ? getNodeCenter(fromNode) : getNodeCenter(toNode);
      end = getArrowEndpoint(toNode, sourceCenter);
    }

    if (!start || !end) return;

    const dx = end.x - start.x;
    const dy = end.y - start.y;
    element.content = {
      ...element.content,
      sign_x: dx >= 0 ? 1 : -1,
      sign_y: dy >= 0 ? 1 : -1,
    };
    // The arrow is drawn from (x, y) towards its signs, so (x, y) must be its start.
    element.x = start.x;
    element.y = start.y;
    element.width = Math.max(1, Math.abs(dx));
    element.height = Math.max(1, Math.abs(dy));
    if (geometry() !== before) movedArrows.add(element.id);
    node.position({ x: element.x, y: element.y });
    if (node instanceof Konva.Arrow) {
      node.points([0, 0, element.width * (element.content.sign_x === -1 ? -1 : 1), element.height * (element.content.sign_y === -1 ? -1 : 1)]);
    }
  }

  function refreshLinkedArrows(persist = true): void {
    renderedElements.forEach((element) => {
      if (element.type !== "arrow") return;
      const node = renderedNodes.get(element.id);
      if (node) updateLinkedArrow(element, node);
    });
    if (persist) {
      movedArrows.forEach((id) => {
        const arrow = renderedElements.get(id);
        if (arrow) void persistElement(arrow);
      });
      movedArrows.clear();
    }
    layer.draw();
  }

  async function createElement(payload: {
    type: BoardElement["type"];
    x: number;
    y: number;
    width: number;
    height: number;
    content: Record<string, unknown>;
  }, undoable = true): Promise<BoardElement | null> {
    // A new photo takes the font chosen for the next texts, so its caption is born with it. Copies keep theirs.
    const { type, content } = payload;
    const fontFamily = type === "image" && !content.caption && !content.fontFamily ? textPrefs.fontFamily : "";
    const element = await apiRequest<BoardElement>(
      `/api/board/elements?session_id=${auth.session.id}`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          type: payload.type,
          x: payload.x,
          y: payload.y,
          width: payload.width,
          height: payload.height,
          rotation: 0,
          z_index: Math.max(-1, ...[...renderedElements.values()].map((item) => item.z_index)) + 1,
          content: fontFamily ? { ...content, fontFamily } : content,
        }),
      },
    );
    addElement(element);
    if (undoable) pushUndo({ kind: "create", elementIds: [element.id] });
    return element;
  }

  /** Brings back a deleted element with the same id, so its links keep working. */
  async function restoreElement(element: BoardElement): Promise<void> {
    addElement(await apiRequest<BoardElement>(`/api/board/elements?session_id=${auth.session.id}`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        id: element.id,
        type: element.type,
        x: element.x,
        y: element.y,
        width: element.width,
        height: element.height,
        rotation: element.rotation,
        z_index: element.z_index,
        content: element.content,
      }),
    }));
    restack();
  }

  const toolMenuButton = document.querySelector<HTMLButtonElement>("#tool-menu-button");
  const toolMenu = document.querySelector<HTMLDivElement>("#tool-menu");
  const objectContextMenu = document.querySelector<HTMLDivElement>("#object-context-menu");
  const selectionBar = document.querySelector<HTMLDivElement>("#selection-bar");
  let objectContextApp: App<Element> | null = null;
  // One app updated in place, so a click on the bar is not lost when the element is drawn again.
  const barState = shallowRef<{ element: BoardElement; ids: string[]; mixed: string[]; dark: boolean } | null>(null);
  // The names that mentions read on the canvas are translated too.
  const stopFollowingLanguage = watch(language, () => refreshMentions());
  const barApp = createApp({
    render: () => {
      const state = barState.value;
      if (!state) return null;
      const many = state.ids.length > 1;
      return h(ObjectContextToolbar, {
        key: state.ids.join(),
        element: state.element,
        dark: state.dark,
        many,
        mixed: state.mixed,
        canReshape: true,
        canCopyId: !many,
        onProperty: changeProperty,
        onAction: (action: ObjectAction) => {
          const element = renderedElements.get(state.element.id);
          if (!element) return;
          if (many && action === "delete") void deleteElements(state.ids);
          else runAction(element, action);
        },
      });
    },
  });
  if (selectionBar) barApp.mount(selectionBar);

  /** The properties of one element, or of several texts at once, take the place of the tool options. */
  function showSelectionBar(ids: ReadonlySet<string>): void {
    if (!selectionBar) return;
    const chosen = [...ids].flatMap((id) => renderedElements.get(id) ?? []);
    // Pins and strings caught along with the texts do not count.
    const texts = chosen.filter((element) => element.type === "text");
    const several = texts.length > 1 && chosen.every((element) => element.type === "text" || isPinOrString(element));
    const targets = several ? texts : chosen.length === 1 ? chosen : [];
    const [first] = targets;
    if (!first) barState.value = null;
    else {
      // A copy, because elements are changed in place and the bar must notice.
      const element = { ...first, content: { ...first.content } };
      const defaults: Record<string, unknown> = { fontFamily: "", fontSize: 18 };
      const mixed = Object.keys(defaults).filter((property) =>
        targets.some((item) => (item.content[property] ?? defaults[property]) !== (first.content[property] ?? defaults[property])));
      if (several) {
        // A toggle shows as on only when every text has it, so one click makes them all alike.
        element.content.bold = targets.every((item) => item.content.bold === true);
        element.content.italic = targets.every((item) => item.content.italic === true);
      }
      barState.value = { element, ids: targets.map(({ id }) => id), mixed, dark: darkTheme };
    }
    selectionBar.hidden = !first;
  }

  function changeProperty(property: string, value: string | number | boolean): void {
    if (property === "fontFamily") textPrefs.fontFamily = String(value);
    // Listed first: drawing an element again refreshes the bar.
    const targets = (barState.value?.ids ?? []).flatMap((id) => renderedElements.get(id) ?? []);
    targets.forEach((element) => {
      const before = cloneElement(element);
      if (property === "shape") Object.assign(element, reshape(element, value as ShapeKind));
      else element.content = { ...element.content, [property]: value };
      rerenderObjectElement(element, before);
    });
  }

  /** A short name for an element: its caption or first line, otherwise what kind of thing it is. */
  function elementLabel(element: BoardElement): string {
    const { label, caption, text, shape } = element.content;
    const own = isFrame(element) ? frameTitle(element)
      : element.type === "image" || shape === "string" ? String(label || caption || "")
      // Mentions inside are dropped, so two texts naming each other cannot nest.
      : element.type === "text" ? markdownToPlainText(String(text ?? "").replace(/#[A-Za-z0-9_-]{16,36}/g, "")).split("\n")[0]
      : "";
    const name = own.replace(/[[\]()]/g, "").trim();
    if (name) return name.length > 30 ? `${name.slice(0, 29)}…` : name;
    if (shape === "pin") return t("kinds.pin");
    if (shape === "string") return t("kinds.string");
    const kinds: Record<string, MessageKey> = { image: msg("kinds.image"), text: msg("kinds.text"), shape: msg("kinds.shape"), drawing: msg("kinds.drawing") };
    return t(kinds[element.type] ?? msg("kinds.item"));
  }

  function editFrameTitle(element: BoardElement): void {
    const tag = (renderedNodes.get(element.id) as Konva.Group | undefined)?.findOne<Konva.Group>(".frame-tag");
    const title = tag?.findOne<Konva.Text>(".frame-title");
    if (!tag || !title) return;
    openTextEditor(frameTitle(element), title.getAbsolutePosition(), (text) => {
      const name = text.replace(/\s+/g, " ").trim().slice(0, 60);
      // The element may have been deleted or drawn again while typing.
      const current = renderedElements.get(element.id);
      if (!current || !name || name === frameTitle(current)) return;
      const before = cloneElement(current);
      current.content = { ...current.content, title: name };
      rerenderObjectElement(current, before);
    }, null, {
      transform: title.getAbsoluteTransform().getMatrix(),
      offset: { x: 0, y: 0 },
      fontSize: FRAME_FONT_SIZE,
      lineHeight: 1,
      fontFamily: boardFontFamily,
      color: defaultColors(darkTheme).ink,
      bold: true,
      node: tag,
    });
    // Typing replaces the whole name.
    stage.container().parentElement?.querySelector<HTMLTextAreaElement>(".inline-text-editor textarea")?.select();
  }

  async function createFrame(x: number, y: number, width: number, height: number): Promise<void> {
    const frame = await createElement({ type: "shape", x, y, width, height, content: { shape: "frame", title: t("tools.frame") } });
    if (frame) editFrameTitle(frame);
  }

  async function copyId(element: BoardElement): Promise<void> {
    await navigator.clipboard.writeText(`#${element.id}`);
    window.dispatchEvent(new CustomEvent("app-feedback", { detail: t("object.idCopied") }));
  }

  /** Draws again the texts that read the name of another element. */
  function refreshMentions(except?: string): void {
    renderedElements.forEach((element) => {
      if (element.type === "text" && element.id !== except && String(element.content.text ?? "").includes("#")) {
        redrawElement(element);
      }
    });
    layer.draw();
  }

  /** Label and folder belong to the image, so every copy of it on the board gets the change. */
  function setImage(src: unknown, change: { label?: string; folder?: string }): void {
    renderedElements.forEach((element) => {
      if (element.type === "image" && element.content.src === src) {
        changeElement(element, { content: { ...element.content, ...change } });
      }
    });
    refreshMentions();
  }

  window.addEventListener("board-set-image", (event) => {
    const { src, change } = (event as CustomEvent<{ src: string; change: { label?: string; folder?: string } }>).detail;
    setImage(src, change);
  }, { signal: listeners.signal });

  async function editLabel(element: BoardElement): Promise<void> {
    const current = String(element.content.label ?? "");
    const label = await promptDialog({
      title: t("object.label"),
      message: t("images.labelField"),
      confirmLabel: t("common.save"),
      value: current,
      maxLength: 60,
    });
    if (label === null || label === current) return;
    setImage(element.content.src, { label });
    window.dispatchEvent(new CustomEvent("app-feedback", { detail: t("images.labelSaved") }));
  }

  async function editStringText(element: BoardElement): Promise<void> {
    const current = String(element.content.label ?? "");
    const label = await promptDialog({
      title: t("object.stringText"),
      message: t("object.stringTextField"),
      confirmLabel: t("common.save"),
      value: current,
      maxLength: 60,
    });
    // The string may have gone while the dialog was open.
    const string = renderedElements.get(element.id);
    if (label === null || label === current || !string) return;
    const before = cloneElement(string);
    // A first text takes the font chosen for the next texts.
    const fontFamily = !current && !string.content.fontFamily ? textPrefs.fontFamily : "";
    string.content = { ...string.content, label, ...(fontFamily ? { fontFamily } : {}) };
    rerenderObjectElement(string, before);
  }

  /** What a link to the element reads as; null when it is no longer on the board. */
  function mentionName(id: string): string | null {
    const target = renderedElements.get(id);
    return target ? elementLabel(target) : null;
  }

  window.addEventListener("board-search", (event) => {
    const request = (event as CustomEvent<SearchRequest>).detail;
    request.results = searchElements(renderedElements.values(), request.query, mentionName);
  }, { signal: listeners.signal });

  /** Centers the board on an element and selects it. */
  function goToElement(id: string): void {
    const node = renderedNodes.get(id) ?? pins.getPinNode(id);
    if (!node) {
      window.dispatchEvent(new CustomEvent("app-feedback", { detail: t("board.gone") }));
      return;
    }
    stage.container().style.cursor = "";
    const box = node.getClientRect({ relativeTo: stage, skipShadow: true });
    const scale = clampScale(Math.min(1, (stage.width() - 160) / box.width, (stage.height() - 180) / box.height));
    setView(scale, {
      x: stage.width() / 2 - (box.x + box.width / 2) * scale,
      y: stage.height() / 2 - (box.y + box.height / 2) * scale,
    });
    select(id);
  }

  function runAction(element: BoardElement, action: ObjectAction): void {
    closeObjectContextMenu();
    if (action === "edit-caption") editCaption(element);
    else if (action === "edit-label") void editLabel(element);
    else if (action === "edit-text") editText(element);
    else if (action === "edit-title") editFrameTitle(element);
    else if (action === "edit-string-text") void editStringText(element);
    else if (action === "copy-id") void copyId(element);
    else if (action === "to-front" || action === "to-back") moveInStack([element.id], action === "to-front");
    else if (action === "duplicate") {
      void createElement({
        type: element.type,
        x: element.x + 24,
        y: element.y + 24,
        width: element.width,
        height: element.height,
        content: { ...cloneElement(element).content },
      });
    } else void deleteElements([element.id]);
  }

  function closeObjectContextMenu(): void {
    if (!objectContextMenu) return;
    objectContextApp?.unmount();
    objectContextApp = null;
    objectContextMenu.replaceChildren();
    objectContextMenu.hidden = true;
  }

  function rerenderObjectElement(element: BoardElement, before: BoardElement = cloneElement(element)): void {
    redrawElement(element);
    recordUpdate(before);
    void persistElement(element);
    refreshLinkedArrows();
    refreshMentions(element.id);
  }

  function openObjectContextMenu(element: BoardElement, clientX: number, clientY: number): void {
    if (!objectContextMenu) return;
    select(element.id);

    objectContextMenu.hidden = false;
    objectContextApp?.unmount();
    const tied = tiedByStrings(renderedElements.values(), element.id);
    objectContextApp = createApp(ObjectMenu, {
      element,
      tied: tied?.flatMap((id) => {
        const text = mentionName(id);
        return text ? [{ id, text }] : [];
      }) ?? null,
      backlinks: textsPointingTo(renderedElements.values(), element.id, mentionName),
      onAction: (action: ObjectAction) => runAction(element, action),
      onLocate: (id: string) => {
        closeObjectContextMenu();
        goToElement(id);
      },
    });
    objectContextApp.mount(objectContextMenu);

    const menuWidth = objectContextMenu.offsetWidth || 180;
    const menuHeight = objectContextMenu.offsetHeight || 160;
    const parentRect = stageContainer?.parentElement?.getBoundingClientRect();
    const viewportLeft = parentRect?.left ?? 0;
    const viewportTop = parentRect?.top ?? 0;
    const parentWidth = parentRect?.width ?? window.innerWidth;
    const parentHeight = parentRect?.height ?? window.innerHeight;
    const left = Math.max(8, Math.min(clientX - viewportLeft, parentWidth - menuWidth - 8));
    const top = Math.max(8, Math.min(clientY - viewportTop, parentHeight - menuHeight - 8));
    objectContextMenu.style.left = `${left}px`;
    objectContextMenu.style.top = `${top}px`;
  }

  toolMenuButton?.addEventListener("click", () => {
    if (!toolMenu) return;
    const willOpen = toolMenu.hidden;
    toolMenu.hidden = !willOpen;
    toolMenu.classList.remove("is-context-menu");
    toolMenu.removeAttribute("style");
    toolMenuButton.setAttribute("aria-expanded", String(willOpen));
  });

  stageContainer.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    if (objectContextMenu && !objectContextMenu.hidden) return;
    if (!toolMenu) return;

    const menuWidth = 232;
    const menuHeight = 9 * 44 + 12;
    const left = Math.max(8, Math.min(event.clientX, window.innerWidth - menuWidth - 8));
    const top = Math.max(8, Math.min(event.clientY - menuHeight / 2, window.innerHeight - menuHeight - 8));

    toolMenu.hidden = false;
    toolMenu.classList.add("is-context-menu");
    toolMenu.style.left = `${left}px`;
    toolMenu.style.bottom = "auto";
    toolMenu.style.top = `${top}px`;
    toolMenuButton?.setAttribute("aria-expanded", "true");
  });

  stageContainer.addEventListener("pointerdown", (event) => {
    if (event.button === 2) return;
    if (objectContextMenu && !objectContextMenu.hidden
      && event.target instanceof Node
      && !objectContextMenu.contains(event.target)) {
      closeObjectContextMenu();
    }
    if (!toolMenu || toolMenu.hidden) return;
    if (!(event.target instanceof HTMLElement) || !toolMenu.contains(event.target)) {
      toolMenu.hidden = true;
      toolMenu.classList.remove("is-context-menu");
      toolMenu.removeAttribute("style");
      toolMenuButton?.setAttribute("aria-expanded", "false");
    }
  });

  document.querySelectorAll<HTMLButtonElement>("[data-tool]").forEach((button) => {
    button.addEventListener("click", () => {
      activeTool = button.dataset.tool ?? "select";
      stage.draggable(activeTool === "pan");
      pins.setTool(activeTool);
      select(null);
      closeObjectContextMenu();
      if (toolMenu) toolMenu.hidden = true;
      toolMenuButton?.setAttribute("aria-expanded", "false");
      document.querySelectorAll<HTMLElement>("[data-tool]").forEach((item) => {
        item.classList.toggle("is-active", item.dataset.tool === activeTool);
      });
      layer.draw();
    });
  });

  stage.on("contextmenu", (event) => {
    event.evt.preventDefault();
    event.cancelBubble = true;
    const pointer = stage.getPointerPosition();
    if (!pointer) return;

    const target = event.target !== stage
      ? event.target.findAncestor((ancestor: Konva.Node) => Boolean(ancestor.name()), true) ?? event.target
      : stage;
    if (target === stage) return;

    const elementId = target.name();
    const element = renderedElements.get(elementId);
    if (!element) return;

    openObjectContextMenu(element, event.evt.clientX, event.evt.clientY);
  });

  const MIN_SCALE = 0.1;
  const MAX_SCALE = 4;
  const clampScale = (scale: number): number => Math.max(MIN_SCALE, Math.min(MAX_SCALE, scale));
  const zoomLevel = document.querySelector<HTMLButtonElement>("#zoom-level");

  function setView(scale: number, position: { x: number; y: number }): void {
    stage.scale({ x: scale, y: scale });
    stage.position(position);
    if (zoomLevel) zoomLevel.textContent = `${Math.round(scale * 100)}%`;
    stage.batchDraw();
  }

  /** Zooms keeping the given screen point in place. */
  function zoomTo(scale: number, anchor = { x: stage.width() / 2, y: stage.height() / 2 }): void {
    const oldScale = stage.scaleX();
    const next = clampScale(scale);
    const point = { x: (anchor.x - stage.x()) / oldScale, y: (anchor.y - stage.y()) / oldScale };
    setView(next, { x: anchor.x - point.x * next, y: anchor.y - point.y * next });
  }

  /** Where each element is, in board coordinates. */
  function contentBoxes(skipShadow: boolean): Area[] {
    const boxesOf = (elements: BoardElement[]) => elements.flatMap(({ id }) => {
      const node = renderedNodes.get(id) ?? pins.getPinNode(id);
      const box = node?.getClientRect({ relativeTo: stage, skipShadow });
      return box && [box.x, box.y, box.width, box.height].every((value) => Math.abs(value) < 1e6) ? [box] : [];
    });
    const all = [...renderedElements.values()];
    // The arrow tool is gone and some old arrows were saved far from everything, so they only
    // count when the board has nothing else.
    let boxes = boxesOf(all.filter((element) => element.type !== "arrow"));
    if (boxes.length === 0) boxes = boxesOf(all);
    return boxes;
  }

  /** The smallest area that holds all the boxes. */
  function boundsOf(boxes: Area[]): Area {
    const x = Math.min(...boxes.map((box) => box.x));
    const y = Math.min(...boxes.map((box) => box.y));
    return {
      x,
      y,
      width: Math.max(1, Math.max(...boxes.map((box) => box.x + box.width)) - x),
      height: Math.max(1, Math.max(...boxes.map((box) => box.y + box.height)) - y),
    };
  }

  function fitAll(): void {
    const boxes = contentBoxes(true);
    if (boxes.length === 0) {
      setView(1, { x: 0, y: 0 });
      return;
    }
    const { x: left, y: top, width, height } = boundsOf(boxes);
    // Leaves room for the toolbar on the left and the zoom buttons at the bottom.
    const margin = { left: 76, right: 32, top: 32, bottom: 72 };
    const freeWidth = stage.width() - margin.left - margin.right;
    const freeHeight = stage.height() - margin.top - margin.bottom;
    const wanted = Math.min(1, freeWidth / width, freeHeight / height);
    const scale = clampScale(wanted);
    let center = { x: left + width / 2, y: top + height / 2 };
    if (wanted < MIN_SCALE) {
      // Too spread out to fit: the middle of the area may be empty, so go where most items are.
      const median = (values: number[]): number => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
      center = {
        x: median(boxes.map((box) => box.x + box.width / 2)),
        y: median(boxes.map((box) => box.y + box.height / 2)),
      };
    }
    setView(scale, {
      x: margin.left + freeWidth / 2 - center.x * scale,
      y: margin.top + freeHeight / 2 - center.y * scale,
    });
  }

  /** Saves a picture of the whole board, without the selection marks. */
  async function saveBoard(format: BoardExportFormat): Promise<void> {
    const boxes = contentBoxes(false);
    if (boxes.length === 0) {
      window.dispatchEvent(new CustomEvent("app-feedback", { detail: t("board.isEmpty") }));
      return;
    }
    const selected = selection.ids();
    pins.cancelString();
    select(null);
    // The picture is drawn before the first pause, so the selection comes back at once.
    const saved = exportBoard(stage, boundsOf(boxes), format, `${auth.session.name} - quadro`, darkTheme ? "#171c18" : "#ecebe4");
    selection.set(selected);
    await saved;
  }

  window.addEventListener("board-export", (event) => {
    saveBoard((event as CustomEvent<BoardExportFormat>).detail).catch((error) => {
      void alertDialog(error instanceof Error ? error.message : t("export.failed"));
    });
  }, { signal: listeners.signal });

  const onClick = (selector: string, handler: () => void): void => {
    document.querySelector(selector)?.addEventListener("click", handler, { signal: listeners.signal });
  };
  onClick("#zoom-in", () => zoomTo(stage.scaleX() * 1.2));
  onClick("#zoom-out", () => zoomTo(stage.scaleX() / 1.2));
  onClick("#zoom-level", () => zoomTo(1));
  onClick("#zoom-fit", fitAll);

  stage.on("wheel", (event) => {
    event.evt.preventDefault();
    const pointer = stage.getPointerPosition();
    if (!pointer) return;
    zoomTo(event.evt.deltaY > 0 ? stage.scaleX() / 1.08 : stage.scaleX() * 1.08, pointer);
  });

  function startDraft(): void {
    const start = getCanvasPosition();
    const screen = stage.getPointerPosition();
    if (!start || !screen) return;
    const look = { stroke: defaultColors(darkTheme).accent, strokeWidth: 1.5, strokeScaleEnabled: false, dash: [6, 4], listening: false, visible: false };
    const preview = activeTool === "shape" && shapePrefs.kind === "circle" ? new Konva.Circle(look) : new Konva.Rect(look);
    layer.add(preview);
    draft = { tool: activeTool, start, screen, dragged: false, preview };
  }

  function draftArea(start: Konva.Vector2d, end: Konva.Vector2d): Area {
    return { x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), width: Math.abs(end.x - start.x), height: Math.abs(end.y - start.y) };
  }

  function updateDraft(): void {
    const position = getCanvasPosition();
    const screen = stage.getPointerPosition();
    if (!draft || !position || !screen) return;
    draft.dragged ||= Math.hypot(screen.x - draft.screen.x, screen.y - draft.screen.y) > CLICK_SLOP;
    if (!draft.dragged) return;
    const area = draftArea(draft.start, position);
    const { preview } = draft;
    preview.visible(true);
    if (preview instanceof Konva.Circle) {
      preview.position({ x: area.x + area.width / 2, y: area.y + area.height / 2 });
      preview.radius(Math.max(area.width, area.height) / 2);
    } else preview.setAttrs(area);
    layer.batchDraw();
  }

  /** Opens an empty text at the point; with a width, the text wraps there. */
  function writeText(position: Konva.Vector2d, width?: number): void {
    const scale = stage.scaleX();
    const screen = { x: position.x * scale + stage.x(), y: position.y * scale + stage.y() };
    const wrapWidth = width === undefined ? AUTO_TEXT_WIDTH : Math.max(MIN_TEXT_WIDTH, width);
    const look = () => ({
      fontSize: textPrefs.fontSize,
      fontFamily: textPrefs.fontFamily || boardFontFamily,
      color: textPrefs.color || (darkTheme ? "#f7f8f4" : "#1d2520"),
      bold: textPrefs.bold,
      italic: textPrefs.italic,
    });
    let stopFollowing: (() => void) | null = null;
    const editor = openTextEditor("", screen, (text) => {
      if (!text.trim()) return;
      const size = estimateTextSize(text.trim(), wrapWidth, textPrefs.fontSize);
      const content = { text: text.trim(), ...textContent(), ...(width === undefined ? {} : { fixedWidth: true }) };
      void createElement({ type: "text", x: position.x, y: position.y, width: size.width, height: size.height, content });
    }, null, {
      transform: [scale, 0, 0, scale, screen.x, screen.y],
      offset: { x: 8, y: 4 },
      width: wrapWidth - 16,
      lineHeight: 1.35,
      ...look(),
    }, () => stopFollowing?.());
    // Choices made in the bar while typing apply to this text.
    if (editor) stopFollowing = watch(textPrefs, () => editor.restyle(look()));
  }

  /** A click creates at the usual size and a drag chooses it, but a frame is only drawn by dragging. */
  function finishDraft(): void {
    const position = getCanvasPosition();
    if (!draft) return;
    const { tool, start, dragged, preview } = draft;
    draft = null;
    preview.destroy();
    layer.batchDraw();
    const area = dragged && position ? draftArea(start, position) : null;
    if (!area) presses.ignoreRepeat();

    if (tool === "text") {
      writeText(area ? { x: area.x, y: area.y } : start, area?.width);
    } else if (tool === "frame") {
      if (area && area.width >= MIN_FRAME_SIDE && area.height >= MIN_FRAME_SIDE) void createFrame(area.x, area.y, area.width, area.height);
    } else {
      let box: Area = { ...start, width: 120, height: 100 };
      // A circle is placed by its center, and a box by its corner.
      if (area && shapePrefs.kind === "circle") {
        const side = Math.max(24, area.width, area.height);
        box = { x: area.x + area.width / 2, y: area.y + area.height / 2, width: side, height: side };
      } else if (area) box = { ...area, width: Math.max(12, area.width), height: Math.max(12, area.height) };
      void createElement({ type: "shape", ...box, content: shapeContent(darkTheme) });
    }
  }

  window.addEventListener("pointerup", (event) => {
    if (!draft) return;
    stage.setPointersPositions(event);
    updateDraft();
    finishDraft();
  }, { signal: listeners.signal });
  window.addEventListener("pointercancel", () => {
    draft?.preview.destroy();
    draft = null;
    layer.batchDraw();
  }, { signal: listeners.signal });

  stage.on("mousedown touchstart", (event) => {
    if (event.target !== stage || selection.isMarqueeActive()) return;
    if (!event.evt.ctrlKey && !event.evt.metaKey) select(null);

    if (activeTool === "drawing") {
      const position = getCanvasPosition();
      if (!position) return;
      const content = { points: [position.x, position.y], ...drawingContent() };
      drawingLine = createShapeNode({ type: "drawing", width: 0, height: 0, content }, darkTheme) as Konva.Line;
      layer.add(drawingLine);
      return;
    }

    if (PLACING_TOOLS.includes(activeTool)) {
      if (("button" in event.evt && event.evt.button > 0) || presses.dismissed()) return;
      startDraft();
      return;
    }

    const screenPosition = stage.getPointerPosition();
    if (!screenPosition) return;
    panStart = { screenX: screenPosition.x, screenY: screenPosition.y, stageX: stage.x(), stageY: stage.y() };
    stageContainer.classList.add("is-panning");
  });

  stage.on("mousemove touchmove", () => {
    if (drawingLine) {
      const position = getCanvasPosition();
      if (!position) return;
      drawingLine.points(drawingLine.points().concat([position.x, position.y]));
      layer.batchDraw();
      return;
    }
    if (draft) {
      updateDraft();
      return;
    }
    if (!panStart) return;
    const position = stage.getPointerPosition();
    if (!position) return;
    stage.position({ x: panStart.stageX + position.x - panStart.screenX, y: panStart.stageY + position.y - panStart.screenY });
    stage.batchDraw();
  });

  stage.on("mouseup touchend", () => {
    panStart = null;
    stageContainer.classList.remove("is-panning");
  });

  /** On the window, so a line released past the edge of the board still ends. */
  function finishDrawing(): void {
    if (!drawingLine) return;

    const points = drawingLine.points();
    const xs = points.filter((_, index) => index % 2 === 0);
    const ys = points.filter((_, index) => index % 2 === 1);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const width = Math.max(1, Math.max(...xs) - minX);
    const height = Math.max(1, Math.max(...ys) - minY);
    const normalizedPoints = points.map((value, index) => index % 2 === 0 ? value - minX : value - minY);
    drawingLine.destroy();
    drawingLine = null;
    void createElement({ type: "drawing", x: minX, y: minY, width, height, content: { points: normalizedPoints, ...drawingContent() } });
  }
  window.addEventListener("pointerup", finishDrawing, { signal: listeners.signal });
  window.addEventListener("pointercancel", finishDrawing, { signal: listeners.signal });

  /** Reverts an action and returns the one that reverts the reversal, for the other stack. */
  async function revert(action: UndoAction): Promise<UndoAction> {
    if (action.kind === "create") {
      const removed: BoardElement[] = [];
      // An element may already be gone together with an earlier one.
      for (const id of action.elementIds) removed.push(...await rechangeElement(id));
      pins.render();
      selection.refresh();
      if (action.captureId) await inboxBridge()?.setPlaced(action.captureId, false);
      return { kind: "delete", elements: removed.sort((a, b) => a.z_index - b.z_index), captureId: action.captureId };
    }

    if (action.kind === "delete") {
      for (const element of action.elements) await restoreElement(element);
      if (action.captureId) await inboxBridge()?.setPlaced(action.captureId, true);
      return { kind: "create", elementIds: action.elements.map(({ id }) => id), captureId: action.captureId };
    }

    const current: BoardElement[] = [];
    [...action.befores].reverse().forEach((before) => {
      const element = renderedElements.get(before.id);
      if (!element) return;
      current.push(cloneElement(element));
      const { x, y, width, height, rotation, z_index, content } = before;
      Object.assign(element, { x, y, width, height, rotation, z_index, content });
      redrawElement(element);
      void persistElement(element);
    });
    restack();
    refreshLinkedArrows();
    refreshMentions();
    return { kind: "update", befores: current };
  }

  let history: Promise<void> = Promise.resolve();

  /** Takes the last action of one stack to the other. Keys held down are handled one at a time. */
  function stepHistory(from: UndoAction[], to: UndoAction[]): void {
    history = history.then(async () => {
      const action = from.pop();
      if (action) to.push(await revert(action));
    }).catch((error) => {
      void alertDialog(error instanceof Error ? error.message : t("errors.undo"));
    });
  }

  /** New elements like the given ones, moved by `offset` and undone together. */
  async function createCopies(sources: BoardElement[], offset: number): Promise<string[]> {
    const copyIds: string[] = [];
    for (const source of sources) {
      const copy = await createElement({
        type: source.type,
        x: source.x + offset,
        y: source.y + offset,
        width: source.width,
        height: source.height,
        content: cloneElement(source).content,
      }, false);
      if (copy) copyIds.push(copy.id);
      if (copy && source.rotation) {
        copy.rotation = source.rotation;
        redrawElement(copy);
        void persistElement(copy);
      }
    }
    if (copyIds.length > 0) pushUndo({ kind: "create", elementIds: copyIds });
    return copyIds;
  }

  async function pasteBoardClipboard(): Promise<void> {
    if (boardClipboard.length === 0) return;
    const offset = boardPasteOffset;
    boardPasteOffset += 24;
    await createCopies(boardClipboard, offset);
  }

  /** The selected elements that can be copied: pins, strings and old arrows are left out. */
  function copyableSelection(): BoardElement[] {
    return selection.ids().flatMap((id) => renderedElements.get(id) ?? [])
      .filter((element) => element.type !== "arrow" && !isPinOrString(element))
      // Copies are created in this order, so they overlap as the originals do.
      .sort((a, b) => (renderedNodes.get(a.id)?.zIndex() ?? 0) - (renderedNodes.get(b.id)?.zIndex() ?? 0));
  }

  /** The copies take the selection, so the next Ctrl+D goes on from them. */
  async function duplicateSelection(): Promise<void> {
    const sources = copyableSelection();
    if (sources.length === 0) return;
    selection.set(await createCopies(sources, 24));
  }

  function selectAll(): void {
    // Picking the tool clears the selection, so it goes first.
    if (activeTool !== "select") toolMenu?.querySelector<HTMLButtonElement>('[data-tool="select"]')?.click();
    selection.set(renderedElements.keys());
  }

  /** The move that a held arrow key is still adding to. */
  let nudge: UndoAction | null = null;

  /** Moves the selection with the arrow keys; holding a key down is undone at once. */
  function nudgeSelection(dx: number, dy: number, held: boolean): void {
    const moving = new Set(selection.ids());
    carriedByFrames(renderedElements.values(), moving, (element) =>
      renderedNodes.get(element.id)?.getClientRect({ relativeTo: stage, skipShadow: true }) ?? null)
      .forEach((id) => moving.add(id));
    const elements = [...moving].flatMap((id) => renderedElements.get(id) ?? [])
      // A string follows its pins, and a pin stuck in an item follows the item.
      .filter((element) => !isString(element)
        && !(isPinOrString(element) && renderedElements.has(String(element.content.target_id))));
    if (elements.length === 0) return;

    if (!held || !nudge || undoStack[undoStack.length - 1] !== nudge) {
      nudge = { kind: "update", befores: elements.map(cloneElement) };
      pushUndo(nudge);
    }
    elements.forEach((element) => {
      element.x += dx;
      element.y += dy;
      (renderedNodes.get(element.id) ?? pins.getPinNode(element.id))?.position({ x: element.x, y: element.y });
      void persistElement(element);
    });
    refreshLinkedArrows();
    pins.refresh();
  }

  /** The image that a pasted photo would fill: the only one selected. */
  function pasteTarget(): BoardElement | undefined {
    const [id, ...others] = selection.ids();
    const element = id && others.length === 0 ? renderedElements.get(id) : undefined;
    return element?.type === "image" ? element : undefined;
  }

  /** Changes the photo and keeps the frame, caption and cross. Label and folder belong to the photo, so they change with it. */
  async function replaceImage(id: string, src: string, about: Record<string, unknown>): Promise<void> {
    const image = new window.Image();
    image.src = src;
    try {
      await image.decode();
    } catch {
      void alertDialog(t("errors.addImage"));
      return;
    }
    // It may have been deleted while the new photo was loading.
    const element = renderedElements.get(id);
    if (!element) return;
    const before = cloneElement(element);
    const { label: _label, folder: _folder, ...kept } = element.content;
    element.content = { ...kept, ...about, src };
    // The longest side stays, with the proportions of the new photo.
    const scale = Math.max(element.width, element.height) / Math.max(image.naturalWidth, image.naturalHeight);
    element.width = Math.max(40, image.naturalWidth * scale);
    element.height = Math.max(40, image.naturalHeight * scale);
    rerenderObjectElement(element, before);
    refreshMentions();
  }

  window.addEventListener("keydown", (event) => {
    if (stageContainer.getClientRects().length === 0) return;
    if (event.key === "Escape") {
      // The first press only cancels what is open; the next one leaves the tool.
      const menuOpen = objectContextMenu?.hidden === false || toolMenu?.hidden === false;
      closeObjectContextMenu();
      if (toolMenu) toolMenu.hidden = true;
      toolMenuButton?.setAttribute("aria-expanded", "false");
      if (pins.cancelString() || menuOpen) {
        event.preventDefault();
        return;
      }
      if (activeTool === "select") return;
    }
    const target = event.target;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement
      || (target instanceof HTMLElement && target.isContentEditable)) {
      return;
    }

    const key = event.key.toLowerCase();
    // A dialog or the help page on top keeps the keyboard.
    if (document.querySelector('[aria-modal="true"]')) return;
    if ((event.ctrlKey || event.metaKey) && (key === "z" || key === "y")) {
      event.preventDefault();
      // Ctrl+Y or Ctrl+Shift+Z redoes.
      if (key === "y" || event.shiftKey) stepHistory(redoStack, undoStack);
      else stepHistory(undoStack, redoStack);
      return;
    }

    let tool = toolForKey(event);
    if (tool === "rect" || tool === "circle") {
      shapePrefs.kind = tool;
      tool = "shape";
    }
    const toolButton = tool ? toolMenu?.querySelector<HTMLButtonElement>(`[data-tool="${tool}"]`) : null;
    if (tool && toolButton) {
      event.preventDefault();
      toolButton.click();
      announceTool(tool);
      return;
    }

    if ((event.ctrlKey || event.metaKey) && !event.altKey && (key === "a" || key === "d")) {
      event.preventDefault();
      if (key === "a") selectAll();
      else if (!event.repeat) void duplicateSelection();
      return;
    }

    if ((event.ctrlKey || event.metaKey) && !event.altKey && (key === "]" || key === "[")) {
      event.preventDefault();
      moveInStack(selection.ids(), key === "]");
      return;
    }

    const arrow = ARROW_KEYS[event.key];
    if (arrow && !event.ctrlKey && !event.metaKey && !event.altKey && selection.ids().length > 0) {
      event.preventDefault();
      const step = event.shiftKey ? 10 : 1;
      nudgeSelection(arrow[0] * step, arrow[1] * step, event.repeat);
      return;
    }

    if (event.key !== "Delete" && event.key !== "Backspace") return;

    if (selection.ids().length === 0) return;
    event.preventDefault();
    void deleteElements(selection.ids());
  }, { signal: listeners.signal });

  stage.on("dblclick dbltap", (event) => {
    if ("button" in event.evt && event.evt.button > 0) return;
    if (event.target === stage) {
      // With the select tool, a double click on an empty area is a shortcut for writing there.
      const position = getCanvasPosition();
      if (position && activeTool === "select" && presses.isDoubleClick() && !event.evt.ctrlKey && !event.evt.metaKey) writeText(position);
      return;
    }

    if (!["select", ...PLACING_TOOLS].includes(activeTool) || (event.target as Konva.Node).getAttr("clickable")) return;
    // Parts of an element may have names of their own, so the element is the ancestor named by an id.
    const targetElement = event.target.findAncestor((ancestor: Konva.Node) => renderedElements.has(ancestor.name()), true) ?? event.target;
    const element = renderedElements.get(targetElement.name());
    if (element?.type === "image") {
      editCaption(element);
      return;
    }
    if (element && isString(element)) void editStringText(element);
    else if (element?.type === "text") editText(element);
    else if (element && isFrame(element)) editFrameTitle(element);
  });

  /** All the images of one drop are undone together. */
  async function addDroppedImages(images: PlacedImage[]): Promise<void> {
    const elementIds: string[] = [];
    try {
      for (const { src, name, x, y, width, height } of images) {
        const created = await createElement({ type: "image", x, y, width, height, content: { src, name } }, false);
        if (created) elementIds.push(created.id);
      }
    } catch (caught) {
      void alertDialog(caught instanceof Error ? caught.message : t("errors.addImage"));
    }
    if (elementIds.length > 0) pushUndo({ kind: "create", elementIds });
  }

  const viewCenter = (): { x: number; y: number } => ({
    x: (stage.width() / 2 - stage.x()) / stage.scaleX(),
    y: (stage.height() / 2 - stage.y()) / stage.scaleY(),
  });

  /** Captures being placed, so a double click does not place one twice. */
  const placing = new Set<string>();

  /** Puts a capture of the inbox on the board, centered on the point, and takes it from the inbox. */
  async function placeCapture(capture: Capture, point: { x: number; y: number }): Promise<void> {
    if (placing.has(capture.id)) return;
    placing.add(capture.id);
    try {
      let payload: Parameters<typeof createElement>[0];
      if (capture.kind === "text") {
        const text = capture.text ?? "";
        const size = estimateTextSize(text, AUTO_TEXT_WIDTH, textPrefs.fontSize);
        payload = { type: "text", x: point.x - size.width / 2, y: point.y - size.height / 2, ...size, content: { text, ...textContent() } };
      } else {
        const image = new window.Image();
        image.src = capture.src ?? "";
        await image.decode();
        const scale = Math.min(1, 320 / Math.max(image.naturalWidth, image.naturalHeight));
        const width = Math.max(40, image.naturalWidth * scale);
        const height = Math.max(40, image.naturalHeight * scale);
        payload = { type: "image", x: point.x - width / 2, y: point.y - height / 2, width, height, content: { src: capture.src, name: capture.name } };
      }
      const created = await createElement(payload, false);
      if (!created) return;
      pushUndo({ kind: "create", elementIds: [created.id], captureId: capture.id });
      await inboxBridge()?.setPlaced(capture.id, true);
    } catch (caught) {
      void alertDialog(caught instanceof Error ? caught.message : t("errors.placeCapture"));
    } finally {
      placing.delete(capture.id);
    }
  }

  window.addEventListener(PLACE_EVENT, (event) => {
    void placeCapture((event as CustomEvent<Capture>).detail, viewCenter());
  }, { signal: listeners.signal });

  const dropTarget = stageContainer.parentElement ?? stageContainer;
  const carriesCapture = (event: DragEvent): boolean => event.dataTransfer?.types.includes(CAPTURE_TYPE) ?? false;
  dropTarget.addEventListener("dragover", (event) => {
    if (carriesCapture(event)) event.preventDefault();
  }, { signal: listeners.signal });
  dropTarget.addEventListener("drop", (event) => {
    if (!carriesCapture(event)) return;
    event.preventDefault();
    const id = event.dataTransfer?.getData(CAPTURE_TYPE);
    stage.setPointersPositions(event);
    const point = getCanvasPosition();
    if (!point) return;
    void inboxBridge()?.list().then((captures) => {
      const capture = captures.find((item) => item.id === id);
      if (capture) return placeCapture(capture, point);
    });
  }, { signal: listeners.signal });

  acceptImageDrop({
    stage,
    target: stageContainer.parentElement ?? stageContainer,
    isEnabled: () => true,
    onDrop: (images) => void addDroppedImages(images),
    onRefused: (message) => window.dispatchEvent(new CustomEvent("app-feedback", { detail: message })),
    signal: listeners.signal,
  });

  function insertPastedImageSource(src: string, name: string): void {
    const image = new window.Image();
    image.onload = () => {
      const scale = Math.min(1, 320 / Math.max(image.naturalWidth, image.naturalHeight));
      const width = Math.max(40, image.naturalWidth * scale);
      const height = Math.max(40, image.naturalHeight * scale);
      const position = getCanvasPosition();
      const center = position ?? {
        x: (stage.width() / 2 - stage.x()) / stage.scaleX(),
        y: (stage.height() / 2 - stage.y()) / stage.scaleY(),
      };
      void createElement({
        type: "image",
        x: center.x - width / 2,
        y: center.y - height / 2,
        width,
        height,
        content: { src, name },
      });
    };
    image.src = src;
  }

  /** A text copied anywhere becomes a text object, with the look chosen for the next texts. */
  function insertPastedText(text: string): void {
    const size = estimateTextSize(text, AUTO_TEXT_WIDTH, textPrefs.fontSize);
    const center = getCanvasPosition() ?? viewCenter();
    createElement({
      type: "text",
      x: center.x - size.width / 2,
      y: center.y - size.height / 2,
      ...size,
      content: { text, ...textContent() },
    }).catch((error) => {
      void alertDialog(error instanceof Error ? error.message : t("errors.addText"));
    });
  }

  /**
   * Copied objects stay here, and the system clipboard only gets a mark of that copy. Whatever is
   * copied afterwards, a print for instance, replaces the mark and is what gets pasted.
   */
  /** Puts the selected objects in the board's clipboard; null when the event is not about them. */
  function copySelection(event: ClipboardEvent): BoardElement[] | null {
    if (stageContainer!.getClientRects().length === 0 || !event.clipboardData) return null;
    const target = event.target;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || (target instanceof HTMLElement && target.isContentEditable)) {
      return null;
    }
    // Text marked on the page is copied as usual.
    if (window.getSelection()?.toString()) return null;

    const copied = copyableSelection();
    if (copied.length === 0) return null;

    event.preventDefault();
    boardClipboard = copied.map(cloneElement);
    boardCopyMark = `${Date.now()}-${Math.random()}`;
    event.clipboardData.setData(BOARD_COPY_TYPE, boardCopyMark);
    return copied;
  }

  window.addEventListener("copy", (event) => {
    if (copySelection(event)) boardPasteOffset = 24;
  }, { signal: listeners.signal });

  window.addEventListener("cut", (event) => {
    const cut = copySelection(event);
    if (!cut) return;
    // The first paste puts them back where they were.
    boardPasteOffset = 0;
    void deleteElements(cut.map(({ id }) => id));
  }, { signal: listeners.signal });

  window.addEventListener("paste", (event) => {
    if (stageContainer.getClientRects().length === 0) return;
    const target = event.target;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || (target instanceof HTMLElement && target.isContentEditable)) {
      return;
    }

    const mark = event.clipboardData?.getData(BOARD_COPY_TYPE);
    if (mark) {
      event.preventDefault();
      // A mark left by another board has nothing to paste here.
      if (mark !== boardCopyMark) return;
      // A single copied photo fills another selected image; on itself, or with none selected, it is duplicated.
      const [copy, ...others] = boardClipboard;
      const filled = pasteTarget();
      if (copy?.type === "image" && others.length === 0 && filled && filled.id !== copy.id) {
        const { src, name, label, folder } = copy.content;
        void replaceImage(filled.id, String(src ?? ""), { name, label, folder });
      } else void pasteBoardClipboard();
      return;
    }

    // Text goes first, as in the capture: programs such as Word also put a picture of it.
    const text = event.clipboardData?.getData("text/plain").trim().slice(0, MAX_PASTED_TEXT);
    if (text) {
      event.preventDefault();
      insertPastedText(text);
      return;
    }

    const fileFromFiles = Array.from(event.clipboardData?.files ?? []).find((f) => f.type.startsWith("image/"));
    const item = Array.from(event.clipboardData?.items ?? []).find((clipboardItem) => clipboardItem.type.startsWith("image/"));
    const file = fileFromFiles ?? item?.getAsFile();
    const replaced = pasteTarget();
    const usePhoto = (src: string, name: string): void => {
      if (replaced) void replaceImage(replaced.id, src, { name });
      else insertPastedImageSource(src, name);
    };
    if (file) {
      event.preventDefault();
      const reader = new FileReader();
      reader.onload = () => {
        const src = String(reader.result ?? "");
        if (src) usePhoto(src, file.name);
      };
      reader.readAsDataURL(file);
      return;
    }

    if (window.sherlockDesktop?.readClipboardImage) {
      event.preventDefault();
      void window.sherlockDesktop.readClipboardImage().then((payload) => {
        if (payload?.src) usePhoto(payload.src, payload.name);
      });
    }
  }, { signal: listeners.signal });

  const resizeObserver = new ResizeObserver(() => {
    // A hidden tab has no size; keep the last one.
    if (stageContainer.clientWidth === 0 || stageContainer.clientHeight === 0) return;
    stage.width(stageContainer.clientWidth);
    stage.height(stageContainer.clientHeight);
  });
  resizeObserver.observe(stageContainer);

  layer.draw();
  // A case opens with everything on its board in sight.
  if (stage.width() > 0 && stage.height() > 0) fitAll();

  return () => {
    listeners.abort();
    stopAutoPan();
    stopMiddlePan();
    presses.release();
    barApp.unmount();
    stopFollowingLanguage();
    resizeObserver.disconnect();
    boardThemeCallbacks.delete(applyBoardTheme);
    stage.destroy();
  };
}
