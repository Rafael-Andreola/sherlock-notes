import Konva from "konva";
import type { EvidenceElement } from "../models/domain";
import { createPinLayer, isPinOrString } from "./pins";
import { createSelection, type Selection } from "./selection";
import { createPhoto, layoutPhoto, type PhotoStyle } from "./photo";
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
  /** Applies the patch to the element at once, then saves it. */
  onUpdateElement: (element: EvidenceElement, patch: Record<string, unknown>) => Promise<void>;
  onDeleteElements: (elements: EvidenceElement[]) => Promise<void>;
  onOpenToolContextMenu: (clientX: number, clientY: number) => void;
  onOpenObjectContextMenu: (element: EvidenceElement, clientX: number, clientY: number) => void;
  onCloseMenus: () => void;
  onCopyElement: (element: EvidenceElement) => Promise<void>;
}

export interface EvidenceStageController {
  setElements: (elements: EvidenceElement[]) => void;
  setTool: (tool: string) => void;
  editTextElement: (element: EvidenceElement) => void;
  editCaption: (element: EvidenceElement) => void;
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
  let drawingLine: Konva.Line | null = null;
  const renderedNodes = new Map<string, Konva.Node>();
  let currentElements: EvidenceElement[] = [];

  function select(element: EvidenceElement | null): void {
    selection.set(element ? [element.id] : []);
  }

  const pins = createPinLayer<EvidenceElement>({
    stage,
    itemLayer: layer,
    editable: isMaster,
    getElements: () => currentElements,
    getItemNode: (id) => renderedNodes.get(id),
    onCreate: (payload) => void callbacks.onCreateElement(payload),
    onSelect: (element, event) => {
      callbacks.onCloseMenus();
      selection.click(element.id, event);
    },
    onDragStart: (element) => selection.beginDrag(element.id),
    onDragMove: () => selection.moveDrag(),
    onDragEnd: () => selection.endDrag(),
    onMove: (element, change) => {
      void callbacks.onUpdateElement(element, change);
      pins.refresh();
    },
    onContextMenu: (element, clientX, clientY) => {
      select(element);
      callbacks.onOpenObjectContextMenu(element, clientX, clientY);
    },
  });

  const selection: Selection = createSelection<EvidenceElement>({
    stage,
    itemLayer: layer,
    transformer,
    isActive: () => isMaster && activeTool === "select",
    getElements: () => currentElements,
    getItemNode: (id) => renderedNodes.get(id),
    getPinNode: (id) => pins.getPinNode(id),
    attachmentAt: (screen) => pins.attachmentAt(screen),
    onChange: (ids) => {
      transformer.moveToTop();
      pins.setSelected(ids);
    },
    onDrag: () => pins.refresh(),
    onMove: (element, change) => void callbacks.onUpdateElement(element, { ...change }),
  });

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

  function photoStyle(): PhotoStyle {
    return {
      fontFamily: "Architects Daughter, cursive",
      dark: document.documentElement.classList.contains("dark-theme"),
    };
  }

  function editCaption(element: EvidenceElement): void {
    const node = renderedNodes.get(element.id);
    if (!isMaster || !node) return;
    const position = node.getAbsoluteTransform().point({ x: 0, y: element.height });
    openTextEditor(
      String(element.content.caption ?? ""),
      position,
      (text) => {
        if (text.trim() === String(element.content.caption ?? "")) return;
        void callbacks.onUpdateElement(element, { content: { ...element.content, caption: text.trim() } });
        setElements(currentElements);
      },
      editorContainer,
    );
  }

  function setElements(elements: EvidenceElement[]): void {
    currentElements = elements;
    select(null);
    renderedNodes.clear();
    layer.getChildren().forEach((child) => {
      if (child !== transformer) child.destroy();
    });

    elements.filter((element) => !isPinOrString(element)).forEach((element) => {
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
        node = createPhoto(element, photoStyle()) as unknown as Konva.Shape;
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
        selection.click(element.id, event.evt);
      });

      if (element.type === "text" && isMaster) {
        node.on("dblclick dbltap", (event) => {
          event.cancelBubble = true;
          editTextElement(element);
        });
      }

      if (element.type === "image" && isMaster) {
        node.on("dblclick dbltap", (event) => {
          if (activeTool !== "select") return;
          event.cancelBubble = true;
          editCaption(element);
        });
      }

      let draggedAlone = false;
      node.on("dragstart", () => {
        draggedAlone = !selection.beginDrag(element.id);
      });

      node.on("dragmove transform", () => {
        if (!selection.moveDrag()) pins.refresh();
      });

      node.on("dragend", () => {
        if (selection.endDrag() || !draggedAlone) return;
        draggedAlone = false;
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
        } else if (element.type === "image") {
          layoutPhoto(node as unknown as Konva.Group, { ...element, width, height }, photoStyle());
        } else {
          node.width(width);
          node.height(height);
        }
        pins.refresh();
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
          select(element);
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
            select(element);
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
    pins.render();
  }

  const handleStageContextMenu = (event: MouseEvent): void => {
    if (!isMaster || event.defaultPrevented) return; // An element already opened its own menu.
    event.preventDefault();
    callbacks.onOpenToolContextMenu(event.clientX, event.clientY);
  };
  stageContainer.addEventListener("contextmenu", handleStageContextMenu);

  stage.on("click tap", (event) => {
    if (event.target === stage) {
      callbacks.onCloseMenus();
      selection.click(null, event.evt);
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
    }
  });

  stage.on("mousemove touchmove", () => {
    const position = stage.getRelativePointerPosition();
    if (!position) return;
    if (drawingLine) {
      drawingLine.points([...drawingLine.points(), position.x, position.y]);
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
    }
  });

  const handleKeyDown = (event: KeyboardEvent): void => {
    if (event.key === "Escape") pins.cancelString();
    if (!isMaster || stageContainer.getClientRects().length === 0) return;
    const tag = (event.target as HTMLElement | null)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    if (event.key === "Delete" || event.key === "Backspace") {
      const ids = new Set(selection.ids());
      if (ids.size === 0) return;
      event.preventDefault();
      void callbacks.onDeleteElements(currentElements.filter(({ id }) => ids.has(id)));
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
      pins.setTool(tool);
      if (tool !== "select") select(null);
    },
    editTextElement,
    editCaption,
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
