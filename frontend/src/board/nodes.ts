import Konva from "konva";
import { lineDash } from "./drawing-prefs";

/** Pieces drawn the same way on the case board and on the clue table. */

interface DrawnElement {
  type: string;
  width: number;
  height: number;
  content: Record<string, unknown>;
}

export function isDarkTheme(): boolean {
  return document.documentElement.classList.contains("dark-theme");
}

export function boardFont(): string {
  return document.documentElement.style.getPropertyValue("--app-font") || "Architects Daughter, cursive";
}

export function defaultColors(dark: boolean): { ink: string; accent: string } {
  return dark ? { ink: "#f7f8f4", accent: "#a8c1b2" } : { ink: "#1d2520", accent: "#3f6654" };
}

/** Drawings, circles and boxes. */
export function createShapeNode(element: DrawnElement, dark: boolean, cornerRadius = 0): Konva.Shape {
  const { content, width, height } = element;
  const { ink, accent } = defaultColors(dark);
  const strokeWidth = Number(content.strokeWidth ?? 3);

  if (element.type === "drawing") {
    return new Konva.Line({
      points: Array.isArray(content.points) ? content.points as number[] : [],
      stroke: String(content.color ?? ink),
      strokeWidth,
      dash: lineDash(content.lineStyle, strokeWidth),
      lineCap: "round",
      lineJoin: "round",
    });
  }

  const outline = { fill: String(content.fill ?? "transparent"), stroke: String(content.color ?? accent), strokeWidth };
  if (element.type === "shape" && content.shape === "circle") {
    return new Konva.Circle({ radius: Math.max(12, width / 2), ...outline });
  }
  return new Konva.Rect({ width, height, cornerRadius, ...outline });
}

/** Touch equivalent of the right click. Moving the finger more than a few pixels cancels it. */
export function attachLongPress(node: Konva.Node, onLongPress: (clientX: number, clientY: number) => void): void {
  let timer: number | null = null;
  let start = { x: 0, y: 0 };
  const cancel = (): void => {
    if (timer !== null) window.clearTimeout(timer);
    timer = null;
  };

  node.on("touchstart", (event) => {
    const touch = (event.evt as TouchEvent).touches?.[0];
    if (!touch) return;
    cancel();
    start = { x: touch.clientX, y: touch.clientY };
    timer = window.setTimeout(() => {
      timer = null;
      if (node.isDragging()) node.stopDrag();
      onLongPress(start.x, start.y);
    }, 450);
  });
  node.on("touchmove", (event) => {
    const touch = (event.evt as TouchEvent).touches?.[0];
    if (touch && Math.hypot(touch.clientX - start.x, touch.clientY - start.y) > 10) cancel();
  });
  node.on("touchend touchcancel", cancel);
}

/** The server moves inline images to files. Keeping its URL avoids sending the image again. */
export function adoptStoredImage(element: { content: Record<string, unknown> }, saved: { content: Record<string, unknown> }): void {
  const src = saved.content.src;
  if (typeof src === "string" && src !== element.content.src) element.content = { ...element.content, src };
}
