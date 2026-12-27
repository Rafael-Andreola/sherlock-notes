import Konva from "konva";
import type { BoardElement } from "../models/domain";
import { createPhoto, layoutPhoto, type PhotoStyle } from "./photo";
import { MIN_FRAME_SIDE, carriedByFrames, isFrame, layoutFrame, orderFrames, type FrameElement } from "./frames";
import { createFrameContents, type FrameContents } from "./frame-resize";
import { attachLongPress, createShapeNode } from "./nodes";
import { type BoardContext, AUTO_TEXT_WIDTH, MIN_TEXT_WIDTH, cloneElement } from "./context";

/** The Konva node of each element, with its drag and resize behaviour. */
export function createElementNodes(board: BoardContext) {
  const { stage, layer, transformer, elements: renderedElements, nodes: renderedNodes, fontFamily: boardFontFamily } = board;

  function photoStyle(): PhotoStyle {
    return { fontFamily: boardFontFamily, dark: board.darkTheme };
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
          board.texts.fillTextGroup(node as unknown as Konva.Group, element);
        } else if (isFrame(element)) {
          element.width *= scaleX;
          element.height *= scaleY;
          layoutFrame(node as unknown as Konva.Group, element as FrameElement, boardFontFamily, board.darkTheme);
        } else {
          applyScale(element, node, scaleX, scaleY);
        }
        node.scale({ x: 1, y: 1 });
      },
      onChange: (element, before) => {
        board.history.recordUpdate(before);
        void board.persistence.persistElement(element);
      },
    });
  }

  function renderElement(element: BoardElement): Konva.Node {
    let node: Konva.Shape;

    if (element.type === "image") {
      node = createPhoto(element, photoStyle()) as unknown as Konva.Shape;
    } else if (element.type === "text") {
      const group = new Konva.Group();
      board.texts.fillTextGroup(group, element);
      node = group as unknown as Konva.Shape;
    } else if (element.type === "arrow") {
      const signX = element.content.sign_x === -1 ? -1 : 1;
      const signY = element.content.sign_y === -1 ? -1 : 1;
      node = new Konva.Arrow({
        points: [0, 0, element.width * signX, element.height * signY],
        pointerLength: 12,
        pointerWidth: 12,
        fill: String(element.content.color ?? (board.darkTheme ? "#a8c1b2" : "#3f6654")),
        stroke: String(element.content.color ?? (board.darkTheme ? "#a8c1b2" : "#3f6654")),
        strokeWidth: Number(element.content.strokeWidth ?? 3),
      });
    } else if (isFrame(element)) {
      const group = new Konva.Group();
      layoutFrame(group, element, boardFontFamily, board.darkTheme);
      node = group as unknown as Konva.Shape;
    } else {
      node = createShapeNode(element, board.darkTheme);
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
      if (board.activeTool !== "pin" && board.activeTool !== "string") board.selection.click(element.id, event.evt);
    });

    node.on("contextmenu", (event) => {
      event.evt.preventDefault();
      event.cancelBubble = true;
      board.menus.openObjectContextMenu(element, event.evt.clientX, event.evt.clientY);
    });

    attachLongPress(node, (clientX, clientY) => board.menus.openObjectContextMenu(element, clientX, clientY));

    node.on("dragstart", () => {
      if (!board.selection.beginDrag(element.id)) dragBefore = cloneElement(element);
    });

    node.on("dragmove", () => {
      if (board.selection.moveDrag()) return;
      element.x = node.x();
      element.y = node.y();
      board.arrows.refreshLinkedArrows(false);
      board.pins.refresh();
    });

    node.on("dragend", () => {
      if (board.selection.endDrag() || !dragBefore) return;
      element.x = node.x();
      element.y = node.y();
      if (dragBefore.x !== element.x || dragBefore.y !== element.y) board.history.recordUpdate(dragBefore);
      board.arrows.refreshLinkedArrows();
      void board.persistence.persistElement(element);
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
        board.texts.fillTextGroup(node as unknown as Konva.Group, element);
      }
      // A frame is drawn again at the new size, so its title keeps its size.
      if (isFrame(element) && (node.scaleX() !== 1 || node.scaleY() !== 1)) {
        element.width = Math.max(MIN_FRAME_SIDE, element.width * node.scaleX());
        element.height = Math.max(MIN_FRAME_SIDE, element.height * node.scaleY());
        node.scale({ x: 1, y: 1 });
        layoutFrame(node as unknown as Konva.Group, element, boardFontFamily, board.darkTheme);
      }
      if (contents) {
        contents.preview({ x: node.x(), y: node.y(), width: element.width, height: element.height });
        board.arrows.refreshLinkedArrows(false);
      }
      board.pins.refresh();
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
        if (changed) board.history.recordUpdate(transformBefore);
      }
      // In the same tick as the frame, so that one undo brings everything back.
      contents?.commit();
      contents = null;
      board.arrows.refreshLinkedArrows();
      board.pins.refresh();
      void board.persistence.persistElement(element);
      transformBefore = null;
      orderFrames(layer);
      layer.draw();
    });

    layer.add(node);
    if (isFrame(element)) orderFrames(layer);
    return node;
  }

  return { photoStyle, applyScale, renderElement };
}
