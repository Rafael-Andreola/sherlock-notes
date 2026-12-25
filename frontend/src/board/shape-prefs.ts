import { reactive } from "vue";
import type { BoardElement } from "../models/domain";

export type ShapeKind = "rect" | "circle";

/** Look of the next shape. An empty color follows the theme. */
export const shapePrefs = reactive({ kind: "rect" as ShapeKind, fill: "transparent", color: "", strokeWidth: 3 });

export function shapeContent(dark: boolean): Record<string, unknown> {
  const { kind, fill, color, strokeWidth } = shapePrefs;
  return { shape: kind, fill, color: color || (dark ? "#a8c1b2" : "#3f6654"), strokeWidth };
}

/**
 * Turns a box into a circle or back, around the same center. A box is placed by its corner and a
 * circle by its center, so the position changes with the kind.
 */
export function reshape(element: BoardElement, kind: ShapeKind): Partial<BoardElement> {
  const angle = (element.rotation * Math.PI) / 180;
  const rotated = (x: number, y: number): { x: number; y: number } => ({
    x: x * Math.cos(angle) - y * Math.sin(angle),
    y: x * Math.sin(angle) + y * Math.cos(angle),
  });
  const content = { ...element.content, shape: kind };

  if (kind === "circle") {
    const offset = rotated(element.width / 2, element.height / 2);
    const size = Math.max(element.width, element.height);
    return { x: element.x + offset.x, y: element.y + offset.y, width: size, height: size, content };
  }

  const radius = Math.max(12, element.width / 2);
  const offset = rotated(radius, radius);
  return { x: element.x - offset.x, y: element.y - offset.y, width: radius * 2, height: radius * 2, content };
}
