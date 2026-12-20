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
  let panStart: { screenX: number; screenY: number; stageX: number; stageY: number } | null = null;
  const headers = { Authorization: `Bearer ${auth.token}` };
  const renderedElements = new Map<string, BoardElement>();

  async function deleteSelectedElement(): Promise<void> {
    if (!selectedNode) return;

    const elementId = selectedNode.name();
    await apiRequest<void>(`/api/board/elements/${elementId}?session_id=${auth.session.id}`, {
      method: "DELETE",
      headers,
    });
    selectedNode.destroy();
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

    if (element.type === "text") {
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

    node.on("click tap", () => {
      selectedNode = node;
      transformer.nodes([node]);
      layer.draw();
    });

    node.on("dragend", () => {
      element.x = node.x();
      element.y = node.y();
      void persistElement(element);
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
      void persistElement(element);
      layer.draw();
    });

    layer.add(node);
    return node;
  }

  board.elements.forEach((element) => {
    renderedElements.set(element.id, element);
    renderElement(element);
  });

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
    if (!drawingLine) return;

    const points = drawingLine.points();
    const xs = points.filter((_, index) => index % 2 === 0);
    const ys = points.filter((_, index) => index % 2 === 1);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const width = Math.max(1, Math.max(...xs) - minX);
    const height = Math.max(1, Math.max(...ys) - minY);
    drawingLine.destroy();
    drawingLine = null;
    void createElement({ type: "drawing", x: minX, y: minY, width, height, content: { points } });
  });

  document.querySelector("#delete-element")?.addEventListener("click", () => {
    void deleteSelectedElement();
  });

  window.addEventListener("keydown", (event) => {
    if (event.key !== "Delete" && event.key !== "Backspace") return;

    const target = event.target;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || (target instanceof HTMLElement && target.isContentEditable)) {
      return;
    }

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

      if (activeTool === "rect" || activeTool === "circle" || activeTool === "arrow") {
        void createElement({
          type: activeTool === "arrow" ? "arrow" : "shape",
          x: position.x,
          y: position.y,
          width: activeTool === "arrow" ? 160 : 120,
          height: activeTool === "arrow" ? 80 : 100,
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
        element.content = { ...element.content, text: text.trim() };
        if (event.target instanceof Konva.Text) {
          event.target.text(text.trim());
        }
        void persistElement(element);
        layer.draw();
      });
    }
  });

  window.addEventListener("resize", () => {
    stage.width(stageContainer.clientWidth);
    stage.height(stageContainer.clientHeight);
  });

  layer.draw();
}
