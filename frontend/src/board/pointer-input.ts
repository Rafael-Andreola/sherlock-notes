import Konva from "konva";
import { watch } from "vue";
import { CLICK_SLOP } from "./pointer";
import { MIN_FRAME_SIDE } from "./frames";
import { openTextEditor } from "./text-editor";
import { drawingContent } from "./drawing-prefs";
import { type Area } from "./export";
import { textContent, textPrefs } from "./text-prefs";
import { shapeContent, shapePrefs } from "./shape-prefs";
import { defaultColors, createShapeNode } from "./nodes";
import { type BoardContext, AUTO_TEXT_WIDTH, MIN_TEXT_WIDTH, PLACING_TOOLS } from "./context";

/** What pressing and dragging on the board does: placing, drawing and panning. */
export function createPointerInput(board: BoardContext) {
  const { stage, stageContainer, layer, presses, signal, fontFamily: boardFontFamily } = board;

  let drawingLine: Konva.Line | null = null;

  /** What a placing tool is drawing, from the press to the release. */
  let draft: { tool: string; start: Konva.Vector2d; screen: Konva.Vector2d; dragged: boolean; preview: Konva.Shape } | null = null;

  let panStart: { screenX: number; screenY: number; stageX: number; stageY: number } | null = null;

  function startDraft(): void {
    const start = board.view.getCanvasPosition();
    const screen = stage.getPointerPosition();
    if (!start || !screen) return;
    const look = { stroke: defaultColors(board.darkTheme).accent, strokeWidth: 1.5, strokeScaleEnabled: false, dash: [6, 4], listening: false, visible: false };
    const preview = board.activeTool === "shape" && shapePrefs.kind === "circle" ? new Konva.Circle(look) : new Konva.Rect(look);
    layer.add(preview);
    draft = { tool: board.activeTool, start, screen, dragged: false, preview };
  }

  function draftArea(start: Konva.Vector2d, end: Konva.Vector2d): Area {
    return { x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), width: Math.abs(end.x - start.x), height: Math.abs(end.y - start.y) };
  }

  function updateDraft(): void {
    const position = board.view.getCanvasPosition();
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
      color: textPrefs.color || (board.darkTheme ? "#f7f8f4" : "#1d2520"),
      bold: textPrefs.bold,
      italic: textPrefs.italic,
    });
    let stopFollowing: (() => void) | null = null;
    const editor = openTextEditor("", screen, (text) => {
      if (!text.trim()) return;
      const size = board.texts.estimateTextSize(text.trim(), wrapWidth, textPrefs.fontSize);
      const content = { text: text.trim(), ...textContent(), ...(width === undefined ? {} : { fixedWidth: true }) };
      void board.store.createElement({ type: "text", x: position.x, y: position.y, width: size.width, height: size.height, content });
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
    const position = board.view.getCanvasPosition();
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
      if (area && area.width >= MIN_FRAME_SIDE && area.height >= MIN_FRAME_SIDE) void board.editing.createFrame(area.x, area.y, area.width, area.height);
    } else {
      let box: Area = { ...start, width: 120, height: 100 };
      // A circle is placed by its center, and a box by its corner.
      if (area && shapePrefs.kind === "circle") {
        const side = Math.max(24, area.width, area.height);
        box = { x: area.x + area.width / 2, y: area.y + area.height / 2, width: side, height: side };
      } else if (area) box = { ...area, width: Math.max(12, area.width), height: Math.max(12, area.height) };
      void board.store.createElement({ type: "shape", ...box, content: shapeContent(board.darkTheme) });
    }
  }

  window.addEventListener("pointerup", (event) => {
    if (!draft) return;
    stage.setPointersPositions(event);
    updateDraft();
    finishDraft();
  }, { signal });

  window.addEventListener("pointercancel", () => {
    draft?.preview.destroy();
    draft = null;
    layer.batchDraw();
  }, { signal });

  stage.on("mousedown touchstart", (event) => {
    if (event.target !== stage || board.selection.isMarqueeActive()) return;
    if (!event.evt.ctrlKey && !event.evt.metaKey) board.store.select(null);

    if (board.activeTool === "drawing") {
      const position = board.view.getCanvasPosition();
      if (!position) return;
      const content = { points: [position.x, position.y], ...drawingContent() };
      drawingLine = createShapeNode({ type: "drawing", width: 0, height: 0, content }, board.darkTheme) as Konva.Line;
      layer.add(drawingLine);
      return;
    }

    if (PLACING_TOOLS.includes(board.activeTool)) {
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
      const position = board.view.getCanvasPosition();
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
    void board.store.createElement({ type: "drawing", x: minX, y: minY, width, height, content: { points: normalizedPoints, ...drawingContent() } });
  }

  window.addEventListener("pointerup", finishDrawing, { signal });

  window.addEventListener("pointercancel", finishDrawing, { signal });

  /** Whether something is being sized or a freehand line is being drawn. */
  const isDrawing = (): boolean => Boolean(draft?.dragged) || drawingLine !== null;

  return { writeText, isDrawing };
}
