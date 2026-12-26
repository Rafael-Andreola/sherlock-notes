/** Images dragged from the computer onto a board. */
import { t } from "../services/i18n";
import type Konva from "konva";

export interface PlacedImage {
  src: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The formats the backend keeps as files. */
const ACCEPTED = new Set(["image/png", "image/jpeg", "image/webp", "image/gif", "image/bmp"]);
const PER_ROW = 4;
const GAP = 24;

function carriesFiles(event: DragEvent): boolean {
  return event.dataTransfer?.types.includes("Files") ?? false;
}

/** A file dropped outside a board would otherwise take the window to it. */
export function guardFileDrops(): void {
  const refuse = (event: DragEvent): void => {
    if (event.defaultPrevented || !carriesFiles(event)) return;
    if (event.target instanceof HTMLInputElement && event.target.type === "file") return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "none";
  };
  window.addEventListener("dragover", refuse);
  window.addEventListener("drop", refuse);
}

function readImage(file: File): Promise<Omit<PlacedImage, "x" | "y"> | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => resolve(null);
    reader.onload = () => {
      const src = String(reader.result ?? "");
      const image = new window.Image();
      image.onerror = () => resolve(null);
      image.onload = () => {
        const scale = Math.min(1, 320 / Math.max(image.naturalWidth, image.naturalHeight));
        resolve({
          src,
          name: file.name,
          width: Math.max(40, Math.round(image.naturalWidth * scale)),
          height: Math.max(40, Math.round(image.naturalHeight * scale)),
        });
      };
      image.src = src;
    };
    reader.readAsDataURL(file);
  });
}

/** The first image is centred on the drop point and the others follow in rows. */
function arrange(images: Omit<PlacedImage, "x" | "y">[], point: { x: number; y: number }): PlacedImage[] {
  if (images.length === 0) return [];
  const left = point.x - images[0].width / 2;
  let x = left;
  let y = point.y - images[0].height / 2;
  let rowHeight = 0;
  return images.map((image, index) => {
    if (index > 0 && index % PER_ROW === 0) {
      x = left;
      y += rowHeight + GAP;
      rowHeight = 0;
    }
    const placed = { ...image, x, y };
    x += image.width + GAP;
    rowHeight = Math.max(rowHeight, image.height);
    return placed;
  });
}

export function acceptImageDrop(options: {
  stage: Konva.Stage;
  /** Receives the drop; usually the wrapper of the canvas and its floating bars. */
  target: HTMLElement;
  isEnabled: () => boolean;
  onDrop: (images: PlacedImage[]) => void;
  onRefused: (message: string) => void;
  signal: AbortSignal;
}): void {
  const { stage, target, isEnabled, onDrop, onRefused, signal } = options;
  const mark = (over: boolean): void => { target.classList.toggle("is-file-over", over); };
  const over = (event: DragEvent): void => {
    if (!carriesFiles(event) || !isEnabled()) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
    mark(true);
  };

  target.addEventListener("dragenter", over, { signal });
  target.addEventListener("dragover", over, { signal });
  target.addEventListener("dragleave", (event) => {
    // Moving between the children of the target also fires this.
    if (!(event.relatedTarget instanceof Node) || !target.contains(event.relatedTarget)) mark(false);
  }, { signal });
  target.addEventListener("drop", (event) => {
    mark(false);
    if (!carriesFiles(event) || !isEnabled()) return;
    event.preventDefault();
    stage.setPointersPositions(event);
    const point = stage.getRelativePointerPosition();
    const files = Array.from(event.dataTransfer?.files ?? []);
    const accepted = files.filter((file) => ACCEPTED.has(file.type));
    if (!point) return;
    void Promise.all(accepted.map(readImage)).then((read) => {
      const images = read.filter((image) => image !== null);
      if (images.length < files.length) {
        onRefused(images.length === 0
          ? t("Só imagens PNG, JPG, WebP, GIF ou BMP podem ir para o quadro")
          : t("Alguns arquivos não são imagens aceitas e ficaram de fora"));
      }
      onDrop(arrange(images, point));
    });
  }, { signal });
}
