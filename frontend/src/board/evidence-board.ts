import Konva from "konva";
import type { EvidenceElement } from "../models/domain";
import { openTextEditor } from "./text-editor";

export interface EvidenceStageCallbacks {
  onCreateElement: (payload: {
    type: EvidenceElement["type"];
    x: number;
    y: number;
    width: number;
    height: number;
    content: Record<string, unknown>;
  }) => Promise<void>;
  onUpdateElement: (element: EvidenceElement, patch: Record<string, unknown>) => Promise<void>;
  onDeleteElement: (element: EvidenceElement) => Promise<void>;
  onOpenToolContextMenu: (clientX: number, clientY: number) => void;
  onOpenObjectContextMenu: (element: EvidenceElement, clientX: number, clientY: number) => void;
  onCloseMenus: () => void;
  onCopyElement: (element: EvidenceElement) => Promise<void>;
}

export interface EvidenceStageController {
  setElements: (elements: EvidenceElement[]) => void;
  setTool: (tool: string) => void;
  getSelectedElement: () => EvidenceElement | null;
  editTextElement: (element: EvidenceElement) => void;
  resize: () => void;
  destroy: () => void;
}

export function createEvidenceStage(
  stageContainer: HTMLDivElement,
  editorContainer: HTMLElement,
  isMaster: boolean,
  callbacks: EvidenceStageCallbacks,
): EvidenceStageController {
  const stage = new Konva.Stage({
    container: stageContainer,
    width: Math.max(1, stageContainer.clientWidth),
    height: Math.max(1, stageContainer.clientHeight),
  });
  const layer = new Konva.Layer();
  stage.add(layer);

  const transformer = new Konva.Transformer({
    rotateEnabled: true,
    keepRatio: false,
    enabledAnchors: ["top-left", "top-right", "bottom-left", "bottom-right"],
    borderStroke: "#5f806f",
    borderStrokeWidth: 1.5,
    borderDash: [6, 4],
    anchorFill: "#ffffff",
    anchorStroke: "#3f6654",
    anchorStrokeWidth: 1.5,
    anchorSize: 10,
    anchorCornerRadius: 3,
    padding: 4,
    rotateAnchorOffset: 24,
  });
  layer.add(transformer);

  let activeTool = "select";
  let selectedElement: EvidenceElement | null = null;
  let drawingLine: Konva.Line | null = null;
  let arrowStart: Konva.Vector2d | null = null;
  let arrowPreview: Konva.Arrow | null = null;
  const renderedNodes = new Map<string, Konva.Node>();

  function editTextElement(element: EvidenceElement): void {
    if (!isMaster) return;
    const node = renderedNodes.get(element.id);
    const pos = node?.getAbsolutePosition() ?? { x: element.x, y: element.y };
    openTextEditor(
      String(element.content.text ?? ""),
      pos,
      (text) => {
        const trimmed = text.trim();
        if (!trimmed || trimmed === String(element.content.text ?? "").trim()) return;
        if (node instanceof Konva.Text) {
          node.text(trimmed);
          layer.draw();
        }
        void callbacks.onUpdateElement(element, { content: { ...element.content, text: trimmed } });
      },
      editorContainer,
    );
  }

  function setElements(elements: EvidenceElement[]): void {
    selectedElement = null;
    transformer.nodes([]);
    renderedNodes.clear();
    layer.getChildren().forEach((child) => {
      if (child !== transformer) child.destroy();
    });

    elements.forEach((element) => {
      let node: Konva.Shape;
      if (element.type === "text") {
        const bold = element.content.bold === true;
        const italic = element.content.italic === true;
        const fontStyle = bold && italic ? "bold italic" : bold ? "bold" : italic ? "italic" : "normal";
        node = new Konva.Text({
          text: String(element.content.text ?? "Texto"),
          fontSize: Number(element.content.fontSize ?? 18),
          fontStyle,
          fontFamily: "Architects Daughter, cursive",
          fill: String(element.content.color ?? "#1d2520"),
          width: element.width,
          height: element.height,
        });
      } else if (element.type === "shape" && element.content.shape === "circle") {
        node = new Konva.Circle({
          radius: Math.max(12, element.width / 2),
          fill: String(element.content.fill ?? "transparent"),
          stroke: String(element.content.color ?? "#3f6654"),
          strokeWidth: Number(element.content.strokeWidth ?? 3),
        });
      } else if (element.type === "shape") {
        node = new Konva.Rect({
          width: element.width,
          height: element.height,
          fill: String(element.content.fill ?? "transparent"),
          stroke: String(element.content.color ?? "#3f6654"),
          strokeWidth: Number(element.content.strokeWidth ?? 3),
          cornerRadius: 6,
        });
      } else if (element.type === "arrow") {
        const signX = Number(element.content.sign_x ?? 1) < 0 ? -1 : 1;
        const signY = Number(element.content.sign_y ?? 1) < 0 ? -1 : 1;
        const color = String(element.content.color ?? "#3f6654");
        node = new Konva.Arrow({
          points: [
            signX < 0 ? element.width : 0,
            signY < 0 ? element.height : 0,
            signX < 0 ? 0 : element.width,
            signY < 0 ? 0 : element.height,
          ],
          pointerLength: 12,
          pointerWidth: 12,
          stroke: color,
          fill: color,
          strokeWidth: Number(element.content.strokeWidth ?? 3),
        });
      } else if (element.type === "drawing") {
        node = new Konva.Line({
          points: Array.isArray(element.content.points) ? (element.content.points as number[]) : [],
          stroke: String(element.content.color ?? "#1d2520"),
          strokeWidth: Number(element.content.strokeWidth ?? 3),
          lineCap: "round",
          lineJoin: "round",
        });
      } else if (element.type === "image") {
        const image = new window.Image();
        const imageNode = new Konva.Image({ image: undefined, width: element.width, height: element.height });
        image.onload = () => {
          imageNode.image(image);
          layer.draw();
        };
        image.src = String(element.content.src ?? "");
        node = imageNode;
      } else {
        node = new Konva.Rect({ width: element.width, height: element.height, fill: "transparent", stroke: "#3f6654" });
      }

      node.setAttrs({
        x: element.x,
        y: element.y,
        rotation: element.rotation,
        draggable: isMaster,
        name: element.id,
      });

      node.on("click tap", (event) => {
        if (!isMaster || activeTool !== "select") return;
        event.cancelBubble = true;
        callbacks.onCloseMenus();
        selectedElement = element;
        transformer.nodes([node]);
        transformer.moveToTop();
        layer.draw();
      });

      if (element.type === "text" && isMaster) {
        node.on("dblclick dbltap", (event) => {
          event.cancelBubble = true;
          editTextElement(element);
        });
      }

      node.on("dragend", () => {
        void callbacks.onUpdateElement(element, { x: node.x(), y: node.y() });
      });

      node.on("transformend", () => {
        const scaleX = node.scaleX();
        const scaleY = node.scaleY();
        node.scaleX(1);
        node.scaleY(1);
        const width = Math.max(12, Math.round(node.width() * scaleX));
        const height = Math.max(12, Math.round(node.height() * scaleY));
        if (element.type === "shape" && element.content.shape === "circle") {
          (node as Konva.Circle).radius(Math.max(12, width / 2));
        } else {
          node.width(width);
          node.height(height);
        }
        void callbacks.onUpdateElement(element, {
          x: node.x(),
          y: node.y(),
          width,
          height,
          rotation: node.rotation(),
        });
      });

      node.on("contextmenu", (event) => {
        event.evt.preventDefault();
        event.cancelBubble = true;
        if (isMaster) {
          selectedElement = element;
          transformer.nodes([node]);
          transformer.moveToTop();
          layer.draw();
          callbacks.onOpenObjectContextMenu(element, event.evt.clientX, event.evt.clientY);
        } else {
          void callbacks.onCopyElement(element);
        }
      });

      let longPressTimer: number | null = null;
      let longPressStart: { x: number; y: number } | null = null;
      node.on("touchstart", (event) => {
        const touch = event.evt.touches?.[0];
        if (!touch) return;
        longPressStart = { x: touch.clientX, y: touch.clientY };
        longPressTimer = window.setTimeout(() => {
          longPressTimer = null;
          if (node.isDragging()) node.stopDrag();
          if (isMaster) {
            selectedElement = element;
            transformer.nodes([node]);
            transformer.moveToTop();
            layer.draw();
            callbacks.onOpenObjectContextMenu(element, touch.clientX, touch.clientY);
          } else {
            void callbacks.onCopyElement(element);
          }
        }, 450);
      });
      node.on("touchmove", (event) => {
        if (longPressTimer === null || !longPressStart) return;
        const touch = event.evt.touches?.[0];
        if (!touch) return;
        if (Math.hypot(touch.clientX - longPressStart.x, touch.clientY - longPressStart.y) > 10) {
          window.clearTimeout(longPressTimer);
          longPressTimer = null;
        }
      });
      node.on("touchend touchcancel", () => {
        if (longPressTimer !== null) {
          window.clearTimeout(longPressTimer);
          longPressTimer = null;
        }
        longPressStart = null;
      });

      renderedNodes.set(element.id, node);
      layer.add(node);
    });

    transformer.moveToTop();
    layer.draw();
  }

  const handleStageContextMenu = (event: MouseEvent): void => {
    if (!isMaster) return;
    event.preventDefault();
    callbacks.onOpenToolContextMenu(event.clientX, event.clientY);
  };
  stageContainer.addEventListener("contextmenu", handleStageContextMenu);

  stage.on("click tap", (event) => {
    if (event.target === stage) {
      callbacks.onCloseMenus();
      selectedElement = null;
      transformer.nodes([]);
      layer.draw();
    }
  });

  stage.on("dblclick dbltap", (event) => {
    if (!isMaster || activeTool !== "text" || event.target !== stage) return;
    const position = stage.getRelativePointerPosition();
    if (!position) return;
    openTextEditor(
      "",
      stage.getPointerPosition() ?? { x: position.x, y: position.y },
      (text) => {
        if (!text.trim()) return;
        void callbacks.onCreateElement({
          type: "text",
          x: position.x,
          y: position.y,
          width: 220,
          height: 72,
          content: { text: text.trim(), fontSize: 18 },
        });
      },
      editorContainer,
    );
  });

  stage.on("mousedown touchstart", (event) => {
    if (!isMaster || event.target !== stage) return;
    if ("button" in event.evt && event.evt.button === 2) return;
    callbacks.onCloseMenus();
    const position = stage.getRelativePointerPosition();
    if (!position) return;
    if (activeTool === "rect" || activeTool === "circle") {
      void callbacks.onCreateElement({
        type: "shape",
        x: position.x,
        y: position.y,
        width: 120,
        height: 100,
        content: { shape: activeTool, fill: "transparent", color: "#3f6654", strokeWidth: 3 },
      });
    } else if (activeTool === "drawing") {
      drawingLine = new Konva.Line({
        points: [position.x, position.y],
        stroke: "#1d2520",
        strokeWidth: 3,
        lineCap: "round",
        lineJoin: "round",
      });
      layer.add(drawingLine);
    } else if (activeTool === "arrow") {
      arrowStart = position;
      arrowPreview = new Konva.Arrow({
        points: [0, 0, 0, 0],
        x: position.x,
        y: position.y,
        pointerLength: 12,
        pointerWidth: 12,
        stroke: "#3f6654",
        fill: "#3f6654",
        strokeWidth: 3,
      });
      layer.add(arrowPreview);
    }
  });

  stage.on("mousemove touchmove", () => {
    const position = stage.getRelativePointerPosition();
    if (!position) return;
    if (drawingLine) {
      drawingLine.points([...drawingLine.points(), position.x, position.y]);
      layer.draw();
    } else if (arrowPreview && arrowStart) {
      arrowPreview.points([0, 0, position.x - arrowStart.x, position.y - arrowStart.y]);
      layer.draw();
    }
  });

  stage.on("mouseup touchend", () => {
    if (drawingLine) {
      const points = drawingLine.points();
      drawingLine.destroy();
      drawingLine = null;
      const xs = points.filter((_, index) => index % 2 === 0);
      const ys = points.filter((_, index) => index % 2 === 1);
      const minX = Math.min(...xs);
      const minY = Math.min(...ys);
      const normalized = points.map((value, index) => (index % 2 === 0 ? value - minX : value - minY));
      void callbacks.onCreateElement({
        type: "drawing",
        x: minX,
        y: minY,
        width: Math.max(1, Math.max(...xs) - minX),
        height: Math.max(1, Math.max(...ys) - minY),
        content: { points: normalized },
      });
    } else if (arrowPreview && arrowStart) {
      const position = stage.getRelativePointerPosition();
      const start = arrowStart;
      arrowPreview.destroy();
      arrowPreview = null;
      arrowStart = null;
      if (position) {
        void callbacks.onCreateElement({
          type: "arrow",
          x: Math.min(start.x, position.x),
          y: Math.min(start.y, position.y),
          width: Math.max(1, Math.abs(position.x - start.x)),
          height: Math.max(1, Math.abs(position.y - start.y)),
          content: { sign_x: position.x >= start.x ? 1 : -1, sign_y: position.y >= start.y ? 1 : -1 },
        });
      }
    }
  });

  const handleKeyDown = (event: KeyboardEvent): void => {
    if (!isMaster || !selectedElement) return;
    const tag = (event.target as HTMLElement | null)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      void callbacks.onDeleteElement(selectedElement);
    }
  };
  window.addEventListener("keydown", handleKeyDown);

  const resize = (): void => {
    const width = stageContainer.clientWidth;
    const height = stageContainer.clientHeight;
    if (width <= 0 || height <= 0) return;
    stage.width(width);
    stage.height(height);
    stage.batchDraw();
  };
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(stageContainer);
  window.addEventListener("resize", resize);

  return {
    setElements,
    setTool: (tool: string) => {
      activeTool = tool;
      stage.draggable(isMaster && activeTool === "pan");
      if (tool !== "select") {
        selectedElement = null;
        transformer.nodes([]);
        layer.draw();
      }
    },
    getSelectedElement: () => selectedElement,
    editTextElement,
    resize,
    destroy: () => {
      stageContainer.removeEventListener("contextmenu", handleStageContextMenu);
      resizeObserver.disconnect();
      window.removeEventListener("resize", resize);
      window.removeEventListener("keydown", handleKeyDown);
      stage.destroy();
    },
  };
}
