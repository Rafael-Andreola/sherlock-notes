/**
 * Named frames group what is on top of them. They are stored as `shape` elements with `content.shape`
 * "frame" and a `content.title`. What a frame holds is not saved: it is whatever lies inside it.
 */
import Konva from "konva";
import { isPin, isString, type PinnableElement } from "./pins";
import type { Area } from "./export";
import { defaultColors } from "./nodes";

export const FRAME_SIZE = { width: 480, height: 320 };
/** A drag shorter than this, in either direction, does not draw a frame. */
export const MIN_FRAME_SIDE = 60;
export const FRAME_FONT_SIZE = 16;
const TAG_HEIGHT = 30;
const PADDING = 12;

export interface FrameElement extends PinnableElement {
  width: number;
  height: number;
}

export function isFrame(element: PinnableElement): boolean {
  return element.type === "shape" && element.content.shape === "frame";
}

export function frameTitle(element: PinnableElement): string {
  return String(element.content.title ?? "").trim() || "Moldura";
}

export function frameColor(element: PinnableElement, dark: boolean): string {
  return String(element.content.color ?? defaultColors(dark).accent);
}

/** Black or white, whichever reads better on the color. */
function inkOn(color: string): string {
  const [r, g, b] = [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? "#1d2520" : "#ffffff";
}

/** Only the border and the title take the mouse, so the inside behaves like the empty board. */
export function layoutFrame(group: Konva.Group, element: FrameElement, fontFamily: string, dark: boolean): void {
  const { width, height } = element;
  const color = frameColor(element, dark);
  group.destroyChildren();
  group.setAttrs({ width, height, frame: true });
  group.add(new Konva.Rect({ width, height, cornerRadius: 10, fill: color, opacity: 0.07, listening: false }));
  group.add(new Konva.Rect({ width, height, cornerRadius: 10, stroke: color, strokeWidth: 2, hitStrokeWidth: 16, fillEnabled: false }));

  const title = new Konva.Text({
    name: "frame-title",
    x: PADDING,
    y: (TAG_HEIGHT - FRAME_FONT_SIZE) / 2,
    text: frameTitle(element),
    fontSize: FRAME_FONT_SIZE,
    fontStyle: "bold",
    fontFamily,
    fill: inkOn(color),
    wrap: "none",
    ellipsis: true,
  });
  const tagWidth = Math.min(width, title.width() + PADDING * 2);
  title.width(Math.max(1, tagWidth - PADDING * 2));
  const tag = new Konva.Group({ name: "frame-tag" });
  tag.add(new Konva.Rect({ width: tagWidth, height: Math.min(height, TAG_HEIGHT), fill: color, cornerRadius: [10, 0, 10, 0] }), title);
  group.add(tag);
}

/** Frames stay behind everything else, the smaller ones above the larger ones they may sit in. */
export function orderFrames(layer: Konva.Layer): void {
  layer.getChildren((node) => node.getAttr("frame") === true)
    .sort((a, b) => a.width() * a.height() - b.width() * b.height())
    .forEach((node) => node.moveToBottom());
}

/**
 * What goes along when the frames among `moving` are dragged: every item whose centre is inside one,
 * including smaller frames and what those hold. Attached pins are left out, as they follow their item.
 */
export function carriedByFrames<T extends FrameElement>(
  elements: Iterable<T>,
  moving: ReadonlySet<string>,
  boxOf: (element: T) => Area | null,
): string[] {
  const all = [...elements];
  const ids = new Set(all.map(({ id }) => id));
  const taken = new Set(moving);
  const frames = all.filter((element) => taken.has(element.id) && isFrame(element));
  const carried: string[] = [];
  // Grows while nested frames are found.
  for (const frame of frames) {
    for (const element of all) {
      if (taken.has(element.id) || isString(element)) continue;
      const { target_id, from_id, to_id } = element.content;
      if (isPin(element) ? ids.has(String(target_id)) : Boolean(from_id || to_id)) continue;
      if (isFrame(element) && element.width * element.height >= frame.width * frame.height) continue;
      const box = isPin(element) ? { x: element.x, y: element.y, width: 0, height: 0 } : boxOf(element);
      if (!box) continue;
      const x = box.x + box.width / 2 - frame.x;
      const y = box.y + box.height / 2 - frame.y;
      if (x < 0 || y < 0 || x > frame.width || y > frame.height) continue;
      taken.add(element.id);
      carried.push(element.id);
      if (isFrame(element)) frames.push(element);
    }
  }
  return carried;
}
