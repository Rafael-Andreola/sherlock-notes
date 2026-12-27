import Konva from "konva";
import type { BoardElement } from "../models/domain";
import { type BoardContext } from "./context";

/** Old arrows follow the items they link. */
export function createLinkedArrows(board: BoardContext) {
  const { layer, elements: renderedElements, nodes: renderedNodes } = board;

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
        if (arrow) void board.persistence.persistElement(arrow);
      });
      movedArrows.clear();
    }
    layer.draw();
  }

  return { refreshLinkedArrows };
}
