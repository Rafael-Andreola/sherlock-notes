import Konva from "konva";
import { createCrossMark } from "./cross-mark";

export type PhotoFrame = "none" | "polaroid" | "instant";

/** Looks a photo can take on the board. The stored image is never changed. */
const FILTERS = {
  gray: "grayscale(1)",
  sepia: "sepia(1)",
  red: "grayscale(1) brightness(1.3)",
  invert: "invert(1)",
  contrast: "grayscale(1) contrast(1.8)",
} as const;

/** Colour multiplied over the filtered copy. No CSS filter gives a strong red that keeps the details. */
const TINTS: Partial<Record<keyof typeof FILTERS, string>> = { red: "#ff2a2a" };

export type PhotoFilter = "none" | keyof typeof FILTERS;

export interface PhotoElement {
  type: string;
  width: number;
  height: number;
  content: Record<string, unknown>;
}

export interface PhotoStyle {
  fontFamily: string;
  dark: boolean;
}

export function photoFrame(element: PhotoElement): PhotoFrame {
  const frame = element.content.frame;
  return frame === "polaroid" || frame === "instant" ? frame : "none";
}

export function photoFilter(element: PhotoElement): PhotoFilter {
  const filter = element.content.filter;
  return typeof filter === "string" && Object.hasOwn(FILTERS, filter) ? filter as PhotoFilter : "none";
}

function photoCaption(element: PhotoElement): string {
  return String(element.content.caption ?? "").trim();
}

/** Frame and caption scale with the photo, so these photos keep their proportions when resized. */
export function keepsPhotoRatio(element: PhotoElement | undefined): boolean {
  return element?.type === "image" && (photoFrame(element) !== "none" || photoCaption(element) !== "");
}

/**
 * Draws photo, frame and caption. The element size is the photo itself and the group origin is its
 * top left corner, so changing the frame does not move the photo or the pins stuck in it.
 */
export function layoutPhoto(group: Konva.Group, element: PhotoElement, style: PhotoStyle): void {
  const { width, height } = element;
  // Set while the caption is being typed: the text field shows it, so here it only takes up its space.
  const draft = group.getAttr("captionDraft") as string | undefined;
  if (draft !== undefined) element = { ...element, content: { ...element.content, caption: draft } };
  const frame = photoFrame(element);
  const caption = photoCaption(element);
  const image = group.getAttr("photo") as HTMLImageElement;
  const unit = Math.min(width, height);
  const margin = unit * 0.07;

  group.destroyChildren();
  group.setAttrs({ width, height, scaleX: 1, scaleY: 1 });

  const text = caption || draft !== undefined
    ? new Konva.Text({
      name: "caption",
      visible: draft === undefined,
      x: 0,
      width,
      text: draft || caption || " ",
      align: "center",
      fontSize: Math.max(9, unit * 0.1),
      lineHeight: 1.2,
      fontFamily: String(element.content.fontFamily || style.fontFamily),
      fill: frame === "none" && style.dark ? "#f7f8f4" : "#1d2520",
    })
    : null;
  const captionBand = text ? text.height() + margin * 1.6 : 0;

  if (frame !== "none") {
    const right = frame === "instant" ? unit * 0.3 : margin;
    const bottom = Math.max(frame === "polaroid" ? unit * 0.28 : margin, captionBand);
    group.add(new Konva.Rect({
      x: -margin,
      y: -margin,
      width: width + margin + right,
      height: height + margin + bottom,
      cornerRadius: unit * 0.012,
      fill: "#fdfdfa",
      stroke: "#dcdcd4",
      strokeWidth: 1,
      shadowColor: "#000000",
      shadowOpacity: 0.28,
      shadowBlur: 10,
      shadowOffset: { x: 2, y: 5 },
    }));
    text?.y(height + (bottom - text.height()) / 2);
  } else {
    text?.y(height + margin * 0.8);
  }

  // A framed photo is fitted whole, never stretched or cropped.
  let box = { x: 0, y: 0, width, height };
  if (keepsPhotoRatio(element) && image.naturalWidth > 0) {
    const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight);
    const fitted = { width: image.naturalWidth * scale, height: image.naturalHeight * scale };
    box = { x: (width - fitted.width) / 2, y: (height - fitted.height) / 2, ...fitted };
  }
  group.add(new Konva.Image({ image: filtered(image, photoFilter(element)), ...box }));
  if (element.content.crossed === true) {
    group.add(createCrossMark(box.width, box.height).move({ x: box.x, y: box.y }));
  }
  if (text) group.add(text);
}

/** Decoded images, so that rebuilding the board does not load them again. */
const images = new Map<string, HTMLImageElement>();

function loadImage(src: string): HTMLImageElement {
  let image = images.get(src);
  if (!image) {
    image = new window.Image();
    image.src = src;
    images.set(src, image);
  }
  return image;
}

/** Filtered copies, made once for each image and filter. */
const filteredImages = new WeakMap<HTMLImageElement, Map<PhotoFilter, HTMLCanvasElement>>();

/** The image as the filter shows it, or the image itself while there is nothing to filter. */
function filtered(image: HTMLImageElement, filter: PhotoFilter): HTMLImageElement | HTMLCanvasElement {
  if (filter === "none" || !image.complete || image.naturalWidth === 0) return image;
  let copies = filteredImages.get(image);
  if (!copies) filteredImages.set(image, copies = new Map());
  let copy = copies.get(filter);
  if (!copy) {
    copy = document.createElement("canvas");
    copy.width = image.naturalWidth;
    copy.height = image.naturalHeight;
    const context = copy.getContext("2d");
    if (!context) return image;
    context.filter = FILTERS[filter];
    context.drawImage(image, 0, 0);
    const tint = TINTS[filter];
    if (tint) {
      context.filter = "none";
      context.globalCompositeOperation = "multiply";
      context.fillStyle = tint;
      context.fillRect(0, 0, copy.width, copy.height);
      // The fill also covered what was transparent: keep only the shape of the image.
      context.globalCompositeOperation = "destination-in";
      context.drawImage(image, 0, 0);
    }
    copies.set(filter, copy);
  }
  return copy;
}

export function createPhoto(element: PhotoElement, style: PhotoStyle): Konva.Group {
  const image = loadImage(String(element.content.src ?? ""));
  const group = new Konva.Group({ photo: image });
  layoutPhoto(group, element, style);
  if (!image.complete) {
    image.addEventListener("load", () => {
      if (!group.getLayer()) return;
      layoutPhoto(group, element, style);
      group.getLayer()?.batchDraw();
    }, { once: true });
  }
  return group;
}
