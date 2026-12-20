import Konva from "konva";
import type { AuthData, Board, BoardElement } from "../models/domain";
import { apiRequest } from "../services/api";
import { openTextEditor } from "./text-editor";
import { markdownToPlainText, parseMarkdown } from "../services/markdown";

const boardThemeCallbacks = new Set<(dark: boolean) => void>();
const boardFontCallbacks = new Set<(fontFamily: string) => void>();

export function setBoardFont(fontFamily: string): void {
  boardFontCallbacks.forEach((callback) => callback(fontFamily));
}

export function setBoardTheme(dark: boolean): void {
  boardThemeCallbacks.forEach((callback) => callback(dark));
}

export async function initializeBoard(auth: AuthData): Promise<void> {
  const stageContainer = document.querySelector<HTMLDivElement>("#board-stage");
  if (!stageContainer) return;

  const board = await apiRequest<Board>(`/api/board?session_id=${auth.session.id}`, {
    headers: { Authorization: `Bearer ${auth.token}` },
  }).catch(() => null);

  if (!board) {
    stageContainer.textContent = "Não foi possível carregar o quadro.";
    return;
  }

  const stage = new Konva.Stage({
    container: stageContainer,
    width: stageContainer.clientWidth,
    height: stageContainer.clientHeight,
  });
  const layer = new Konva.Layer();
  stage.add(layer);

  const transformer = new Konva.Transformer({
    rotateEnabled: true,
    keepRatio: false,
    enabledAnchors: ["top-left", "top-right", "bottom-left", "bottom-right"],
  });
  layer.add(transformer);

  let activeTool = "select";
  let selectedNode: Konva.Node | null = null;
  let drawingLine: Konva.Line | null = null;
  let arrowStart: { x: number; y: number; id: string | null } | null = null;
  let arrowPreview: Konva.Arrow | null = null;
  let arrowHandles: Konva.Group | null = null;
  let snapIndicator: Konva.Circle | null = null;
  let connectionPoints: Konva.Group | null = null;
  let connectionPointsElementId: string | null = null;
  let hoveredConnectionNode: Konva.Node | null = null;
  let panStart: { screenX: number; screenY: number; stageX: number; stageY: number } | null = null;
  const headers = { Authorization: `Bearer ${auth.token}` };
  const renderedElements = new Map<string, BoardElement>();
  const renderedNodes = new Map<string, Konva.Node>();
  let boardClipboard: BoardElement[] = [];
  let boardPasteOffset = 24;
  const persistenceQueues = new Map<string, Promise<void>>();
  const pendingPersistence = new Map<string, BoardElement>();

  type UndoAction =
    | { kind: "create"; elementId: string }
    | { kind: "delete"; element: BoardElement }
    | { kind: "update"; before: BoardElement; elementId: string };

  const undoStack: UndoAction[] = [];

  function cloneElement(element: BoardElement): BoardElement {
    return {
      ...element,
      content: JSON.parse(JSON.stringify(element.content)) as Record<string, unknown>,
    };
  }

  function pushUndo(action: UndoAction): void {
    undoStack.push(action);
    if (undoStack.length > 50) undoStack.shift();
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

  function findSnapTarget(position: { x: number; y: number }, excludedId?: string): { id: string; point: { x: number; y: number } } | null {
    const threshold = 28 / stage.scaleX();
    const candidatesFound: Array<{ id: string; point: { x: number; y: number }; distance: number }> = [];

    renderedNodes.forEach((node, id) => {
      if (id === excludedId) return;
      const element = renderedElements.get(id);
      if (!element || element.type === "arrow") return;

      const rect = node.getClientRect({ relativeTo: layer });
      const candidates = [
        { x: rect.x, y: rect.y + rect.height / 2 },
        { x: rect.x + rect.width, y: rect.y + rect.height / 2 },
        { x: rect.x + rect.width / 2, y: rect.y },
        { x: rect.x + rect.width / 2, y: rect.y + rect.height },
        { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 },
      ];

      candidates.forEach((point) => {
        const distance = Math.hypot(point.x - position.x, point.y - position.y);
        if (distance <= threshold) {
          candidatesFound.push({ id, point, distance });
        }
      });
    });

    candidatesFound.sort((left, right) => left.distance - right.distance);
    const nearest = candidatesFound[0];
    return nearest ? { id: nearest.id, point: nearest.point } : null;
  }

  function normalizeArrowGeometry(element: BoardElement, start: { x: number; y: number }, end: { x: number; y: number }): void {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    element.x = dx >= 0 ? start.x : end.x;
    element.y = dy >= 0 ? start.y : end.y;
    element.width = Math.max(1, Math.abs(dx));
    element.height = Math.max(1, Math.abs(dy));
    element.content = {
      ...element.content,
      sign_x: dx >= 0 ? 1 : -1,
      sign_y: dy >= 0 ? 1 : -1,
    };
  }

  function clearArrowHandles(): void {
    arrowHandles?.destroy();
    arrowHandles = null;
  }

  function clearConnectionPoints(): void {
    connectionPoints?.destroy();
    connectionPoints = null;
    connectionPointsElementId = null;
  }

  function refreshHoveredConnectionPoints(): void {
    if (!hoveredConnectionNode) return;
    const element = renderedElements.get(hoveredConnectionNode.name());
    if (!element) {
      hoveredConnectionNode = null;
      clearConnectionPoints();
      return;
    }
    showConnectionPoints(element, hoveredConnectionNode);
  }

  function showConnectionPoints(element: BoardElement, node: Konva.Node): void {
    if (element.type === "arrow") return;

    hoveredConnectionNode = node;
    if (connectionPoints && connectionPointsElementId !== element.id) {
      clearConnectionPoints();
    }
    const rect = node.getClientRect({ relativeTo: layer });
    const points = [
      { x: rect.x, y: rect.y + rect.height / 2 },
      { x: rect.x + rect.width, y: rect.y + rect.height / 2 },
      { x: rect.x + rect.width / 2, y: rect.y },
      { x: rect.x + rect.width / 2, y: rect.y + rect.height },
    ];

    if (connectionPoints) {
      connectionPoints.getChildren().forEach((dot, index) => {
        dot.position(points[index] ?? points[0]);
        dot.scale({ x: 1, y: 1 });
      });
      layer.draw();
      return;
    }

    connectionPoints = new Konva.Group({ listening: true });
    connectionPointsElementId = element.id;

    points.forEach((point) => {
      const dot = new Konva.Circle({
        x: point.x,
        y: point.y,
        radius: 7 / stage.scaleX(),
        fill: "#ffffff",
        stroke: "#9d3328",
        strokeWidth: 2 / stage.scaleX(),
        name: "connection-point",
        listening: true,
      });

      dot.on("mouseenter", () => {
        stageContainer?.classList.add("is-connecting");
        dot.scale({ x: 1.25, y: 1.25 });
        layer.draw();
      });
      dot.on("mouseleave", () => {
        stageContainer?.classList.remove("is-connecting");
        dot.scale({ x: 1, y: 1 });
        layer.draw();
      });
      dot.on("mousedown touchstart", (event) => {
        event.cancelBubble = true;
        clearConnectionPoints();
        arrowStart = { x: point.x, y: point.y, id: element.id };
        arrowPreview = new Konva.Arrow({
          points: [0, 0, 0, 0],
          x: point.x,
          y: point.y,
          pointerLength: 12,
          pointerWidth: 12,
          fill: "#9d3328",
          stroke: "#9d3328",
          strokeWidth: 3,
        });
        layer.add(arrowPreview);
        layer.draw();
      });

      connectionPoints?.add(dot);
    });

    layer.add(connectionPoints);
    layer.draw();
  }

  async function deleteSelectedElement(): Promise<void> {
    if (!selectedNode) return;

    const elementId = selectedNode.name();
    const element = renderedElements.get(elementId);
    if (!element) return;

    if (hoveredConnectionNode === selectedNode) {
      hoveredConnectionNode = null;
      clearConnectionPoints();
    }

    const linkedArrowIds = Array.from(renderedElements.values())
      .filter((candidate) => candidate.type === "arrow"
        && (candidate.content.from_id === elementId || candidate.content.to_id === elementId))
      .map((arrow) => arrow.id);

    await apiRequest<void>(`/api/board/elements/${elementId}?session_id=${auth.session.id}`, {
      method: "DELETE",
      headers,
    });

    linkedArrowIds.forEach((arrowId) => {
      renderedNodes.get(arrowId)?.destroy();
      renderedNodes.delete(arrowId);
      renderedElements.delete(arrowId);
    });
    pushUndo({ kind: "delete", element: cloneElement(element) });
    selectedNode.destroy();
    renderedNodes.delete(elementId);
    transformer.nodes([]);
    selectedNode = null;
    renderedElements.delete(elementId);
    layer.draw();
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
        `/api/board/elements/${element.id}?session_id=${auth.session.id}`,
        {
          method: "PATCH",
          headers,
          body: JSON.stringify({
            version: element.version,
            x: element.x,
            y: element.y,
            width: element.width,
            height: element.height,
            rotation: element.rotation,
            z_index: element.z_index,
            evidence_id: element.evidence_id,
            content: element.content,
          }),
        },
        );
        latest.version = updated.version;
        latest.updated_at = updated.updated_at;
        element.version = updated.version;
        element.updated_at = updated.updated_at;
        pendingPersistence.delete(element.id);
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
                  evidence_id: latest.evidence_id,
                  content: latest.content,
                }),
              },
            );
            element.version = retried.version;
            element.updated_at = retried.updated_at;
            pendingPersistence.delete(element.id);
          } catch (retryError) {
            window.alert(retryError instanceof Error ? retryError.message : "Conflito ao salvar elemento");
          }
        }
      }
    });

    persistenceQueues.set(element.id, queue);
  }

  function renderElement(element: BoardElement): Konva.Node {
    let node: Konva.Shape;

    if (element.type === "image") {
      const imageElement = new window.Image();
      node = new Konva.Image({
        width: element.width,
        height: element.height,
        image: imageElement,
      });
      imageElement.onload = () => {
        node.width(element.width);
        node.height(element.height);
        layer.draw();
      };
      imageElement.src = String(element.content.src ?? "");
    } else if (element.type === "text") {
      const markdownText = String(element.content.text ?? "Texto");
      const baseFontSize = Number(element.content.fontSize ?? 18);
      const group = new Konva.Group();
      let cursorY = 4;

      parseMarkdown(markdownText).forEach((line) => {
        const isHeading = line.kind === "heading";
        const fontSize = isHeading ? baseFontSize * 1.55 : baseFontSize;
        let cursorX = 8;

        line.segments.forEach((segment) => {
          const textNode = new Konva.Text({
            x: cursorX,
            y: cursorY,
            text: segment.text,
            fontSize,
            fontStyle: segment.bold || isHeading ? "bold" : segment.italic ? "italic" : "normal",
            fontFamily: boardFontFamily,
            fill: darkTheme ? "#f7f8f4" : "#1d2520",
          });
          group.add(textNode);
          cursorX += textNode.width();
        });

        cursorY += fontSize * 1.35;
      });

      group.width(element.width);
      group.height(Math.max(element.height, cursorY));
      node = group as unknown as Konva.Shape;
    } else if (element.type === "arrow") {
      const signX = element.content.sign_x === -1 ? -1 : 1;
      const signY = element.content.sign_y === -1 ? -1 : 1;
      node = new Konva.Arrow({
        points: [0, 0, element.width * signX, element.height * signY],
        pointerLength: 12,
        pointerWidth: 12,
        fill: "#9d3328",
        stroke: "#9d3328",
        strokeWidth: 3,
      });
    } else if (element.type === "drawing") {
      node = new Konva.Line({
        points: Array.isArray(element.content.points) ? element.content.points as number[] : [],
        stroke: "#1d2520",
        strokeWidth: 3,
        lineCap: "round",
        lineJoin: "round",
      });
    } else if (element.type === "shape" && element.content.shape === "circle") {
      node = new Konva.Circle({
        radius: Math.max(12, element.width / 2),
        fill: "rgba(157,51,40,0.12)",
        stroke: "#9d3328",
        strokeWidth: 3,
      });
    } else {
      node = new Konva.Rect({
        width: element.width,
        height: element.height,
        fill: "rgba(223,228,220,0.65)",
        stroke: "#1d2520",
        strokeWidth: 2,
      });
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

    node.on("mouseenter", () => {
      if (activeTool === "select") showConnectionPoints(element, node);
    });

    node.on("mouseleave", () => {
      const target = stage.getRelativePointerPosition();
      if (!target || !hoveredConnectionNode) return;
      const hoveredRect = hoveredConnectionNode.getClientRect({ relativeTo: layer });
      const isOverHoveredNode = target.x >= hoveredRect.x && target.x <= hoveredRect.x + hoveredRect.width
        && target.y >= hoveredRect.y && target.y <= hoveredRect.y + hoveredRect.height;
      if (!isOverHoveredNode) {
        hoveredConnectionNode = null;
        clearConnectionPoints();
        stageContainer?.classList.remove("is-connecting");
      }
    });

    node.on("click tap", () => {
      selectedNode = node;
      transformer.nodes([node]);
      clearArrowHandles();
      if (element.type === "arrow") showArrowHandles(element, node);
      layer.draw();
    });

    node.on("dragstart", () => {
      dragBefore = cloneElement(element);
    });

    node.on("dragmove", () => {
      element.x = node.x();
      element.y = node.y();
      refreshHoveredConnectionPoints();
      refreshLinkedArrows(false);
    });

    node.on("dragend", () => {
      element.x = node.x();
      element.y = node.y();
      if (dragBefore && (dragBefore.x !== element.x || dragBefore.y !== element.y)) {
        pushUndo({ kind: "update", before: dragBefore, elementId: element.id });
      }
      refreshLinkedArrows();
      void persistElement(element);
      if (hoveredConnectionNode === node) showConnectionPoints(element, node);
      dragBefore = null;
    });

    node.on("transformstart", () => {
      transformBefore = cloneElement(element);
    });

    node.on("transform", () => {
      refreshHoveredConnectionPoints();
    });

    node.on("transformend", () => {
      const scaleX = node.scaleX();
      const scaleY = node.scaleY();
      element.x = node.x();
      element.y = node.y();
      element.rotation = node.rotation();
      element.width = Math.max(1, element.width * scaleX);
      element.height = Math.max(1, element.height * scaleY);

      if (node instanceof Konva.Text) {
        node.width(element.width);
        node.height(element.height);
      } else if (node instanceof Konva.Image) {
        node.width(element.width);
        node.height(element.height);
      } else if (node instanceof Konva.Arrow) {
        const signX = element.content.sign_x === -1 ? -1 : 1;
        const signY = element.content.sign_y === -1 ? -1 : 1;
        node.points([0, 0, element.width * signX, element.height * signY]);
      } else if (node instanceof Konva.Circle) {
        node.radius(Math.max(12, Math.max(element.width, element.height) / 2));
      } else if (node instanceof Konva.Line) {
        node.points(node.points().map((value, index) => index % 2 === 0 ? value * scaleX : value * scaleY));
      } else if (node instanceof Konva.Rect) {
        node.width(element.width);
        node.height(element.height);
      }

      node.scaleX(1);
      node.scaleY(1);
      if (transformBefore) {
        const changed = transformBefore.x !== element.x
          || transformBefore.y !== element.y
          || transformBefore.width !== element.width
          || transformBefore.height !== element.height
          || transformBefore.rotation !== element.rotation;
        if (changed) pushUndo({ kind: "update", before: transformBefore, elementId: element.id });
      }
      refreshLinkedArrows();
      void persistElement(element);
      if (hoveredConnectionNode === node) showConnectionPoints(element, node);
      transformBefore = null;
      layer.draw();
    });

    layer.add(node);
    return node;
  }

  let darkTheme = document.documentElement.classList.contains("dark-theme");
  let boardFontFamily = document.documentElement.style.getPropertyValue("--app-font") || "Architects Daughter, cursive";

  board.elements.forEach((element) => {
    renderedElements.set(element.id, element);
    renderElement(element);
  });

  const applyBoardTheme = (dark: boolean): void => {
    darkTheme = dark;
    renderedNodes.forEach((node, elementId) => {
      const element = renderedElements.get(elementId);
      if (!element) return;
      node.destroy();
      renderedNodes.set(elementId, renderElement(element));
    });
    refreshLinkedArrows();
    layer.draw();
  };

  const applyBoardFont = (fontFamily: string): void => {
    boardFontFamily = fontFamily;
    applyBoardTheme(darkTheme);
  };

  boardThemeCallbacks.add(applyBoardTheme);
  boardFontCallbacks.add(applyBoardFont);

  stage.on("destroy", () => {
    boardThemeCallbacks.delete(applyBoardTheme);
    boardFontCallbacks.delete(applyBoardFont);
  });

  function updateLinkedArrow(element: BoardElement, node: Konva.Node): void {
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
    element.x = dx >= 0 ? start.x : end.x;
    element.y = dy >= 0 ? start.y : end.y;
    element.width = Math.max(1, Math.abs(dx));
    element.height = Math.max(1, Math.abs(dy));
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
      renderedElements.forEach((element) => {
        if (element.type !== "arrow") return;
        void persistElement(element);
      });
    }
    layer.draw();
  }

  function showArrowHandles(element: BoardElement, arrowNode: Konva.Node): void {
    clearArrowHandles();
    arrowHandles = new Konva.Group();

    const signX = element.content.sign_x === -1 ? -1 : 1;
    const signY = element.content.sign_y === -1 ? -1 : 1;
    let start = signX >= 0
      ? { x: element.x, y: element.y }
      : { x: element.x + element.width, y: element.y };
    let end = signX >= 0
      ? { x: element.x + element.width, y: element.y + element.height * signY }
      : { x: element.x, y: element.y + element.height * signY };

    const fromNode = typeof element.content.from_id === "string" ? renderedNodes.get(element.content.from_id) : null;
    const toNode = typeof element.content.to_id === "string" ? renderedNodes.get(element.content.to_id) : null;
    if (fromNode) start = getArrowEndpoint(fromNode, toNode ? getNodeCenter(toNode) : end);
    if (toNode) end = getArrowEndpoint(toNode, fromNode ? getNodeCenter(fromNode) : start);

    const createHandle = (endpoint: "from" | "to", initial: { x: number; y: number }): Konva.Circle => {
      let handleBefore: BoardElement | null = null;
      const handle = new Konva.Circle({
        x: initial.x,
        y: initial.y,
        radius: 8,
        fill: "#ffffff",
        stroke: "#9d3328",
        strokeWidth: 3,
        draggable: true,
        name: `arrow-${endpoint}-handle`,
      });

      handle.on("dragstart", () => {
        handleBefore = cloneElement(element);
      });

      handle.on("dragmove", () => {
        const position = getCanvasPosition() ?? { x: handle.x(), y: handle.y() };
        const snap = findSnapTarget(position, element.id);
        const point = snap?.point ?? position;
        handle.position(point);

        if (snapIndicator) snapIndicator.destroy();
        snapIndicator = new Konva.Circle({
          x: point.x,
          y: point.y,
          radius: 12,
          fill: "rgba(157,51,40,0.12)",
          stroke: "#9d3328",
          strokeWidth: 2,
          listening: false,
        });
        layer.add(snapIndicator);

        if (endpoint === "from") {
          const currentSignX = element.content.sign_x === -1 ? -1 : 1;
          const currentSignY = element.content.sign_y === -1 ? -1 : 1;
          const currentEnd = {
            x: element.x + element.width * currentSignX,
            y: element.y + element.height * currentSignY,
          };
          normalizeArrowGeometry(element, point, currentEnd);
          element.content = {
            ...element.content,
            from_id: snap?.id ?? null,
          };
        } else {
          const currentSignX = element.content.sign_x === -1 ? -1 : 1;
          const currentSignY = element.content.sign_y === -1 ? -1 : 1;
          const currentStart = {
            x: element.x,
            y: element.y,
          };
          if (currentSignX === -1) currentStart.x += element.width;
          if (currentSignY === -1) currentStart.y += element.height;
          normalizeArrowGeometry(element, currentStart, point);
          element.content = {
            ...element.content,
            to_id: snap?.id ?? null,
          };
        }

        arrowNode.position({ x: element.x, y: element.y });
        if (arrowNode instanceof Konva.Arrow) {
          const signX = element.content.sign_x === -1 ? -1 : 1;
          const signY = element.content.sign_y === -1 ? -1 : 1;
          arrowNode.points([0, 0, element.width * signX, element.height * signY]);
        }
        layer.draw();
      });

      handle.on("dragend", () => {
        snapIndicator?.destroy();
        snapIndicator = null;
        if (handleBefore) pushUndo({ kind: "update", before: handleBefore, elementId: element.id });
        void persistElement(element);
        clearArrowHandles();
        showArrowHandles(element, arrowNode);
        refreshLinkedArrows();
        clearArrowHandles();
        showArrowHandles(element, arrowNode);
      });

      arrowHandles?.add(handle);
      return handle;
    };

    normalizeArrowGeometry(element, start, end);
    createHandle("from", start);
    createHandle("to", end);
    layer.add(arrowHandles);
    layer.draw();
  }

  async function createElement(payload: {
    type: BoardElement["type"];
    x: number;
    y: number;
    width: number;
    height: number;
    content: Record<string, unknown>;
  }): Promise<BoardElement | null> {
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
          z_index: renderedElements.size,
          content: payload.content,
        }),
      },
    );
    renderedElements.set(element.id, element);
    renderElement(element);
    pushUndo({ kind: "create", elementId: element.id });
    layer.draw();
    return element;
  }

  const toolMenuButton = document.querySelector<HTMLButtonElement>("#tool-menu-button");
  const toolMenu = document.querySelector<HTMLDivElement>("#tool-menu");

  toolMenuButton?.addEventListener("click", () => {
    if (!toolMenu) return;
    const willOpen = toolMenu.hidden;
    toolMenu.hidden = !willOpen;
    toolMenuButton.setAttribute("aria-expanded", String(willOpen));
  });

  document.querySelectorAll<HTMLButtonElement>("[data-tool]").forEach((button) => {
    button.addEventListener("click", () => {
      activeTool = button.dataset.tool ?? "select";
      stage.draggable(activeTool === "pan");
      transformer.nodes([]);
      selectedNode = null;
      clearArrowHandles();
      clearConnectionPoints();
      hoveredConnectionNode = null;
      if (toolMenu) toolMenu.hidden = true;
      toolMenuButton?.setAttribute("aria-expanded", "false");
      document.querySelectorAll<HTMLElement>(".tool-menu [data-tool]").forEach((item) => {
        item.classList.toggle("is-active", item === button);
      });
      layer.draw();
    });
  });

  stage.on("wheel", (event) => {
    event.evt.preventDefault();
    const oldScale = stage.scaleX();
    const pointer = stage.getPointerPosition();
    if (!pointer) return;
    const newScale = event.evt.deltaY > 0 ? oldScale / 1.08 : oldScale * 1.08;
    const point = { x: (pointer.x - stage.x()) / oldScale, y: (pointer.y - stage.y()) / oldScale };
    stage.scale({ x: newScale, y: newScale });
    stage.position({ x: pointer.x - point.x * newScale, y: pointer.y - point.y * newScale });
    refreshHoveredConnectionPoints();
    stage.batchDraw();
  });

  stage.on("mousedown touchstart", (event) => {
    if (activeTool === "arrow") {
      const position = getCanvasPosition();
      if (!position) return;
      transformer.nodes([]);
      selectedNode = null;

      let fromId: string | null = null;
      let start = position;
      if (event.target !== stage) {
        const targetName = event.target.name();
        if (targetName) {
          fromId = targetName;
          start = getNodeCenter(event.target);
        }
      }

      arrowStart = { ...start, id: fromId };
      arrowPreview = new Konva.Arrow({
        points: [0, 0, 0, 0],
        x: start.x,
        y: start.y,
        pointerLength: 12,
        pointerWidth: 12,
        fill: "#9d3328",
        stroke: "#9d3328",
        strokeWidth: 3,
      });
      layer.add(arrowPreview);
      return;
    }

    if (event.target !== stage) return;
    transformer.nodes([]);
    selectedNode = null;
    clearArrowHandles();
    clearConnectionPoints();
    hoveredConnectionNode = null;
    clearConnectionPoints();
    hoveredConnectionNode = null;

    if (activeTool === "drawing") {
      const position = getCanvasPosition();
      if (!position) return;
      drawingLine = new Konva.Line({ points: [position.x, position.y], stroke: "#1d2520", strokeWidth: 3, lineCap: "round", lineJoin: "round" });
      layer.add(drawingLine);
      return;
    }

    const screenPosition = stage.getPointerPosition();
    if (!screenPosition) return;
    panStart = { screenX: screenPosition.x, screenY: screenPosition.y, stageX: stage.x(), stageY: stage.y() };
    stageContainer.classList.add("is-panning");
  });

  stage.on("mousemove touchmove", () => {
    if (arrowPreview && arrowStart) {
      const position = getCanvasPosition();
      if (!position) return;
      const snap = findSnapTarget(position, arrowStart.id ?? undefined);
      let end = snap?.point ?? position;
      if (snap) {
        const targetNode = renderedNodes.get(snap.id);
        if (targetNode) end = getArrowEndpoint(targetNode, arrowStart);
      }
      arrowPreview.points([0, 0, end.x - arrowStart.x, end.y - arrowStart.y]);
      layer.batchDraw();
      return;
    }
    if (drawingLine) {
      const position = getCanvasPosition();
      if (!position) return;
      drawingLine.points(drawingLine.points().concat([position.x, position.y]));
      layer.batchDraw();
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

    if (arrowPreview && arrowStart) {
      const position = getCanvasPosition();
      let toId: string | null = null;
      let end = position ?? arrowStart;
      if (position) {
        const snap = findSnapTarget(position, arrowStart.id ?? undefined);
        if (snap) {
          toId = snap.id;
          const targetNode = renderedNodes.get(snap.id);
          end = targetNode ? getArrowEndpoint(targetNode, arrowStart) : snap.point;
        }
      }

      if (position) {
        const start = arrowStart;
        const dx = end.x - start.x;
        const dy = end.y - start.y;
        const width = Math.max(1, Math.abs(dx));
        const height = Math.max(1, Math.abs(dy));
        arrowPreview.destroy();
        arrowPreview = null;
        snapIndicator?.destroy();
        snapIndicator = null;
        arrowStart = null;
        void createElement({
          type: "arrow",
          x: dx >= 0 ? start.x : end.x,
          y: dy >= 0 ? start.y : end.y,
          width,
          height,
          content: { shape: "arrow", from_id: start.id, to_id: toId, sign_x: dx >= 0 ? 1 : -1, sign_y: dy >= 0 ? 1 : -1 },
        });
      }
      return;
    }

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
    void createElement({ type: "drawing", x: minX, y: minY, width, height, content: { points: normalizedPoints } });
  });

  async function undoLastAction(): Promise<void> {
    const action = undoStack.pop();
    if (!action) return;

    if (action.kind === "create") {
      await apiRequest<void>(`/api/board/elements/${action.elementId}?session_id=${auth.session.id}`, {
        method: "DELETE",
        headers,
      });
      const node = renderedNodes.get(action.elementId);
      node?.destroy();
      renderedNodes.delete(action.elementId);
      renderedElements.delete(action.elementId);
      transformer.nodes([]);
      selectedNode = null;
      layer.draw();
      return;
    }

    if (action.kind === "delete") {
      await createElement({
        type: action.element.type,
        x: action.element.x,
        y: action.element.y,
        width: action.element.width,
        height: action.element.height,
        content: action.element.content,
      });
      undoStack.pop();
      return;
    }

    const element = renderedElements.get(action.elementId);
    if (!element) return;
    const node = renderedNodes.get(action.elementId);

    const updated = await apiRequest<BoardElement>(
      `/api/board/elements/${action.elementId}?session_id=${auth.session.id}`,
      {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          version: element.version,
          x: action.before.x,
          y: action.before.y,
          width: action.before.width,
          height: action.before.height,
          rotation: action.before.rotation,
          z_index: action.before.z_index,
          evidence_id: action.before.evidence_id,
          content: action.before.content,
        }),
      },
    );

    Object.assign(element, updated);
    if (node) {
      node.position({ x: updated.x, y: updated.y });
      node.rotation(updated.rotation);
      if (node instanceof Konva.Text || node instanceof Konva.Image || node instanceof Konva.Rect) {
        node.width(updated.width);
        node.height(updated.height);
      } else if (node instanceof Konva.Circle) {
        node.radius(Math.max(12, Math.max(updated.width, updated.height) / 2));
      } else if (node instanceof Konva.Line) {
        node.points(Array.isArray(updated.content.points) ? updated.content.points as number[] : []);
      } else if (node instanceof Konva.Arrow) {
        const signX = updated.content.sign_x === -1 ? -1 : 1;
        const signY = updated.content.sign_y === -1 ? -1 : 1;
        node.points([0, 0, updated.width * signX, updated.height * signY]);
      }
    }
    refreshLinkedArrows();
    layer.draw();
  }

  document.querySelector("#delete-element")?.addEventListener("click", () => {
    void deleteSelectedElement();
  });

  async function pasteBoardClipboard(): Promise<void> {
    if (boardClipboard.length === 0) return;

    const idMap = new Map<string, string>();

    for (const source of boardClipboard) {
      if (source.type === "arrow") continue;

      const pasted = await createElement({
        type: source.type,
        x: source.x + boardPasteOffset,
        y: source.y + boardPasteOffset,
        width: source.width,
        height: source.height,
        content: cloneElement(source).content,
      });

      if (pasted) {
        const pastedElement = renderedElements.get(pasted.id);
        if (pastedElement) {
          pastedElement.rotation = source.rotation;
          idMap.set(source.id, pasted.id);
        }
      }
    }

    for (const source of boardClipboard) {
      if (source.type !== "arrow") continue;

      const fromId = typeof source.content.from_id === "string" ? idMap.get(source.content.from_id) ?? source.content.from_id : null;
      const toId = typeof source.content.to_id === "string" ? idMap.get(source.content.to_id) ?? source.content.to_id : null;

      await createElement({
        type: "arrow",
        x: source.x + boardPasteOffset,
        y: source.y + boardPasteOffset,
        width: source.width,
        height: source.height,
        content: {
          ...cloneElement(source).content,
          from_id: fromId,
          to_id: toId,
        },
      });
    }

    boardPasteOffset += 24;
  }

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && arrowPreview) {
      arrowPreview.destroy();
      arrowPreview = null;
      arrowStart = null;
      snapIndicator?.destroy();
      snapIndicator = null;
      clearConnectionPoints();
      clearArrowHandles();
      event.preventDefault();
      layer.draw();
      return;
    }
    const target = event.target;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || (target instanceof HTMLElement && target.isContentEditable)) {
      return;
    }

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "c") {
      if (!selectedNode) return;
      const element = renderedElements.get(selectedNode.name());
      if (!element) return;

      event.preventDefault();
      boardClipboard = [cloneElement(element)];

      if (element.type !== "arrow") {
        renderedElements.forEach((candidate) => {
          if (candidate.type === "arrow"
            && (candidate.content.from_id === element.id || candidate.content.to_id === element.id)) {
            boardClipboard.push(cloneElement(candidate));
          }
        });
      }
      boardPasteOffset = 24;
      return;
    }

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "v") {
      event.preventDefault();
      void pasteBoardClipboard();
      return;
    }

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      void undoLastAction();
      return;
    }

    if (event.key !== "Delete" && event.key !== "Backspace") return;

    if (!selectedNode) return;
    event.preventDefault();
    void deleteSelectedElement();
  });

  stage.on("dblclick dbltap", (event) => {
    if (event.target === stage) {
      const position = getCanvasPosition();
      const screenPosition = stage.getPointerPosition();
      if (!position || !screenPosition || activeTool === "select" || activeTool === "pan") return;

      if (activeTool === "text") {
        openTextEditor("", screenPosition, (text) => {
          if (!text.trim()) return;
          const size = estimateTextSize(text.trim(), 220, 18);
          void createElement({ type: "text", x: position.x, y: position.y, width: size.width, height: size.height, content: { text: text.trim(), fontSize: 18 } });
        });
        return;
      }

      if (activeTool === "rect" || activeTool === "circle") {
        void createElement({
          type: "shape",
          x: position.x,
          y: position.y,
          width: 120,
          height: 100,
          content: { shape: activeTool },
        });
      }
      return;
    }

    if (activeTool !== "select") return;
    const targetElement = event.target.findAncestor((ancestor: Konva.Node) => Boolean(ancestor.name()), true) ?? event.target;
    if (event.target instanceof Konva.Text || event.target instanceof Konva.Group) {
      const elementId = targetElement.name() || event.target.name();
      const element = renderedElements.get(elementId);
      if (!element) return;
      const pointer = stage.getPointerPosition();
      if (!pointer) return;
      const existingNode = renderedNodes.get(element.id);
      const position = existingNode
        ? existingNode.getAbsolutePosition()
        : { x: pointer.x, y: pointer.y };
      openTextEditor(String(element.content.text ?? ""), position, (text) => {
        if (!text.trim()) return;
        if (text.trim() === String(element.content.text ?? "").trim()) return;
        const before = cloneElement(element);
        element.content = { ...element.content, text: text.trim() };
        const fontSize = Number(element.content.fontSize ?? 18);
        const size = estimateTextSize(text.trim(), element.width, fontSize);
        element.height = size.height;
        if (event.target instanceof Konva.Text) {
          event.target.text(text.trim());
          event.target.height(size.height);
        } else if (event.target instanceof Konva.Group) {
          const existingNode = renderedNodes.get(element.id);
          if (existingNode) {
            existingNode.destroy();
            const replacement = renderElement(element);
            renderedNodes.set(element.id, replacement);
          }
        }
        pushUndo({ kind: "update", before, elementId: element.id });
        void persistElement(element);
        layer.draw();
      });
    }
  });

  window.addEventListener("paste", (event) => {
    const target = event.target;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || (target instanceof HTMLElement && target.isContentEditable)) {
      return;
    }

    const item = Array.from(event.clipboardData?.items ?? []).find((clipboardItem) => clipboardItem.type.startsWith("image/"));
    const file = item?.getAsFile();
    if (!file) return;

    event.preventDefault();
    const reader = new FileReader();
    reader.onload = () => {
      const src = String(reader.result ?? "");
      if (!src) return;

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
          content: { src, name: file.name },
        });
      };
      image.src = src;
    };
    reader.readAsDataURL(file);
  });

  window.addEventListener("resize", () => {
    stage.width(stageContainer.clientWidth);
    stage.height(stageContainer.clientHeight);
    refreshHoveredConnectionPoints();
  });

  layer.draw();
}
