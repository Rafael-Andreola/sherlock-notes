/**
 * Resizing a frame resizes what it holds. Positions follow the frame in both directions; text,
 * photos, circles and rotated items keep their proportions, so they grow by the smaller factor.
 */
import type Konva from "konva";
import type { Area } from "./export";
import { isPin, type PinnableElement } from "./pins";

const MIN_FONT_SIZE = 6;
/** Space around the lines of a text box, which does not grow with the font. */
const TEXT_PADDING = 16;

interface Resizable extends PinnableElement {
  width: number;
  height: number;
  rotation: number;
}

export interface FrameContentsHost<T extends Resizable> {
  /** The frame as it was before the resize. */
  frame: Area & { id: string };
  inside: T[];
  elements: Iterable<T>;
  getNode: (id: string) => Konva.Node | undefined;
  boxOf: (element: T) => Area | null;
  /** Widest a text draws without a width chosen by hand. */
  maxAutoTextWidth: number;
  clone: (element: T) => T;
  /** Turns the preview scale of a node into the element's real size. */
  redraw: (element: T, node: Konva.Node, scaleX: number, scaleY: number) => void;
  /** Called once per changed element, all in the same tick. */
  onChange: (element: T, before: T) => void;
}

export interface FrameContents {
  /** Shows the contents following the frame, which now covers `area`. */
  preview: (area: Area) => void;
  /** Keeps what the last preview showed. */
  commit: () => void;
}

export function createFrameContents<T extends Resizable>(host: FrameContentsHost<T>): FrameContents {
  const { frame } = host;
  const origin = { x: frame.x, y: frame.y, width: frame.width, height: frame.height };
  const items = host.inside.flatMap((element) => {
    const node = host.getNode(element.id);
    const box = isPin(element) ? { x: element.x, y: element.y, width: 0, height: 0 } : host.boxOf(element);
    if (!box) return [];
    const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    return [{ element, node, center, before: host.clone(element) }];
  });

  // Pins measured in pixels on their item, which have to be moved by hand. Others follow by themselves.
  const resized = new Set([frame.id, ...items.map(({ element }) => element.id)]);
  const pins = [...host.elements].flatMap((element) => {
    const target = String(element.content.target_id ?? "");
    if (!isPin(element) || !resized.has(target)) return [];
    const node = host.getNode(target);
    const inPixels = target === frame.id || node?.getClassName() === "Text" || (node?.getClassName() === "Group" && !node.getAttr("photo"));
    return inPixels ? [{ element, target, before: host.clone(element) }] : [];
  });

  let last: { x: number; y: number } | null = null;
  const factors = new Map<string, { x: number; y: number }>();

  function factorOf(element: T, scaleX: number, scaleY: number): { x: number; y: number } {
    const free = element.rotation === 0 && element.type !== "text" && element.type !== "image" && element.content.shape !== "circle";
    if (free) return { x: scaleX, y: scaleY };
    let factor = Math.min(scaleX, scaleY);
    if (element.type === "text") {
      // Font sizes are whole numbers, and the box follows the size actually used.
      const size = Number(element.content.fontSize ?? 18);
      factor = Math.max(MIN_FONT_SIZE, Math.round(size * factor)) / size;
    }
    return { x: factor, y: factor };
  }

  function movePins(scaleX: number, scaleY: number): void {
    pins.forEach(({ element, target, before }) => {
      const factor = target === frame.id ? { x: scaleX, y: scaleY } : factors.get(target)!;
      element.content = { ...before.content, u: Number(before.content.u ?? 0) * factor.x, v: Number(before.content.v ?? 0) * factor.y };
    });
  }

  return {
    preview(area) {
      const scaleX = area.width / origin.width;
      const scaleY = area.height / origin.height;
      last = { x: scaleX, y: scaleY };
      items.forEach(({ element, node, center, before }) => {
        const factor = factorOf(before, scaleX, scaleY);
        factors.set(element.id, factor);
        // The centre keeps its relative place in the frame, and the item grows around it.
        element.x = area.x + (center.x - origin.x) * scaleX - (center.x - before.x) * factor.x;
        element.y = area.y + (center.y - origin.y) * scaleY - (center.y - before.y) * factor.y;
        node?.position({ x: element.x, y: element.y });
        node?.scale(factor);
      });
      movePins(scaleX, scaleY);
    },

    commit() {
      if (!last || (last.x === 1 && last.y === 1)) return;
      items.forEach(({ element, node, before }) => {
        const factor = factors.get(element.id)!;
        if (element.type === "text") {
          const fontSize = Math.round(Number(before.content.fontSize ?? 18) * factor.x);
          const width = Math.ceil((before.width - TEXT_PADDING) * factor.x + TEXT_PADDING) + 2;
          const fixedWidth = before.content.fixedWidth === true || width > host.maxAutoTextWidth;
          element.content = { ...before.content, fontSize, fixedWidth };
          if (fixedWidth) element.width = width;
        }
        if (node) host.redraw(element, node, factor.x, factor.y);
        host.onChange(element, before);
      });
      pins.forEach(({ element, before }) => host.onChange(element, before));
    },
  };
}
