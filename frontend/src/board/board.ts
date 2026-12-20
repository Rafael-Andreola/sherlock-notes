import Konva from "konva";
import type { AuthData, Board, BoardElement } from "../models/domain";
import { apiRequest } from "../services/api";
import { openTextEditor } from "./text-editor";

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
  let panStart: { screenX: number; screenY: number; stageX: number; stageY: number } | null = null;
  const headers = { Authorization: `Bearer ${auth.token}` };
  const renderedElements = new Map<string, BoardElement>();
  const renderedNodes = new Map<string, Konva.Node>();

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

  async function deleteSelectedElement(): Promise<void> {
    if (!selectedNode) return;

    const elementId = selectedNode.name();
    const element = renderedElements.get(elementId);
    if (!element) return;

    await apiRequest<void>(`/api/board/elements/${elementId}?session_id=${auth.session.id}`, {
      method: "DELETE",
      headers,
    });
    pushUndo({ kind: "delete", element: cloneElement(element) });
    selectedNode.destroy();
    renderedNodes.delete(elementId);
    transformer.nodes([]);
    selectedNode = null;
    renderedElements.delete(elementId);
    layer.draw();
  }

  function getCanvasPosition(): { x: number; y: number } | null {
    const position = stage.getRelativePointerPosition();
    return position ? { x: position.x, y: position.y } : null;
  }

  async function persistElement(element: BoardElement): Promise<void> {
    try {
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
      element.version = updated.version;
      element.updated_at = updated.updated_at;
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "Conflito ao salvar elemento");
    }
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
      node = new Konva.Text({
        text: String(element.content.text ?? "Texto"),
        width: element.width,
        height: element.height,
        wrap: "word",
        padding: 8,
        fontSize: Number(element.content.fontSize ?? 18),
        fill: "#1d2520",
      });
    } else if (element.type === "arrow") {
      node = new Konva.Arrow({
        points: [0, 0, element.width, element.height],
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

    node.on("click tap", () => {
      selectedNode = node;
      transformer.nodes([node]);
      layer.draw();
    });

    node.on("dragstart", () => {
      dragBefore = cloneElement(element);
    });

    node.on("dragend", () => {
      element.x = node.x();
      element.y = node.y();
      if (dragBefore && (dragBefore.x !== element.x || dragBefore.y !== element.y)) {
        pushUndo({ kind: "update", before: dragBefore, elementId: element.id });
      }
      refreshLinkedArrows();
      void persistElement(element);
      dragBefore = null;
    });

    node.on("transformstart", () => {
      transformBefore = cloneElement(element);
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
        node.points([0, 0, element.width, element.height]);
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
      transformBefore = null;
      layer.draw();
    });

    layer.add(node);
    return node;
  }

  board.elements.forEach((element) => {
    renderedElements.set(element.id, element);
    renderElement(element);
  });

  function updateLinkedArrow(element: BoardElement, node: Konva.Node): void {
    const fromId = typeof element.content.from_id === "string" ? element.content.from_id : null;
    const toId = typeof element.content.to_id === "string" ? element.content.to_id : null;
    const fromNode = fromId ? renderedNodes.get(fromId) : null;
    const toNode = toId ? renderedNodes.get(toId) : null;
    if (!fromNode || !toNode) return;

    const start = getNodeCenter(fromNode);
    const end = getNodeCenter(toNode);
    element.x = start.x;
    element.y = start.y;
    element.width = end.x - start.x;
    element.height = end.y - start.y;
    node.position({ x: start.x, y: start.y });
    if (node instanceof Konva.Arrow) node.points([0, 0, element.width, element.height]);
  }

  function refreshLinkedArrows(): void {
    renderedElements.forEach((element) => {
      if (element.type !== "arrow") return;
      const node = renderedNodes.get(element.id);
      if (node) updateLinkedArrow(element, node);
    });
    renderedElements.forEach((element) => {
      if (element.type !== "arrow") return;
      void persistElement(element);
    });
    layer.draw();
  }

  async function createElement(payload: {
    type: BoardElement["type"];
    x: number;
    y: number;
    width: number;
    height: number;
    content: Record<string, unknown>;
  }): Promise<void> {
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
      arrowPreview.points([0, 0, position.x - arrowStart.x, position.y - arrowStart.y]);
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

  stage.on("mouseup touchend", (event) => {
    panStart = null;
    stageContainer.classList.remove("is-panning");

    if (arrowPreview && arrowStart) {
      const position = getCanvasPosition();
      let toId: string | null = null;
      let end = position ?? arrowStart;
      if (position && event.target !== stage) {
        const targetName = event.target.name();
        if (targetName) {
          toId = targetName;
          end = getNodeCenter(event.target);
        }
      }

      if (position) {
        const start = arrowStart;
        const width = end.x - start.x;
        const height = end.y - start.y;
        arrowPreview.destroy();
        arrowPreview = null;
        arrowStart = null;
        void createElement({
          type: "arrow",
          x: start.x,
          y: start.y,
          width,
          height,
          content: { shape: "arrow", from_id: start.id, to_id: toId },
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
        node.points([0, 0, updated.width, updated.height]);
      }
    }
    refreshLinkedArrows();
    layer.draw();
  }

  document.querySelector("#delete-element")?.addEventListener("click", () => {
    void deleteSelectedElement();
  });

  window.addEventListener("keydown", (event) => {
    const target = event.target;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || (target instanceof HTMLElement && target.isContentEditable)) {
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
          void createElement({ type: "text", x: position.x, y: position.y, width: 220, height: 72, content: { text: text.trim(), fontSize: 18 } });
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
    if (event.target instanceof Konva.Text) {
      const elementId = event.target.name();
      const element = renderedElements.get(elementId);
      if (!element) return;
      const pointer = stage.getPointerPosition();
      if (!pointer) return;
      openTextEditor(String(element.content.text ?? ""), pointer, (text) => {
        if (!text.trim()) return;
        if (text.trim() === String(element.content.text ?? "").trim()) return;
        const before = cloneElement(element);
        element.content = { ...element.content, text: text.trim() };
        if (event.target instanceof Konva.Text) {
          event.target.text(text.trim());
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
  });

  layer.draw();
}
