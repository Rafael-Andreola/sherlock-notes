import { t } from "../services/i18n";
import Konva from "konva";
import { downloadBlob, fileName } from "../services/files";

export type BoardExportFormat = "png" | "pdf";

const MARGIN = 32;
/** Limits that keep the canvas of a very spread out board within what the browser can draw. */
const MAX_SIDE = 8192;
const MAX_AREA = 40_000_000;
/** Largest page a PDF reader accepts, in points. */
const MAX_PAGE = 14400;

export interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Draws `area` of the board, given in board coordinates, whatever the zoom and position on screen. */
function drawArea(stage: Konva.Stage, area: Area, background: string): HTMLCanvasElement {
  const width = Math.ceil(area.width + MARGIN * 2);
  const height = Math.ceil(area.height + MARGIN * 2);
  const ratio = Math.min(2, MAX_SIDE / Math.max(width, height), Math.sqrt(MAX_AREA / (width * height)));
  const view = { scale: stage.scale(), position: stage.position() };
  let drawn: HTMLCanvasElement;
  try {
    stage.scale({ x: 1, y: 1 });
    stage.position({ x: MARGIN - area.x, y: MARGIN - area.y });
    drawn = stage.toCanvas({ x: 0, y: 0, width, height, pixelRatio: ratio });
  } finally {
    stage.scale(view.scale);
    stage.position(view.position);
    stage.batchDraw();
  }

  const canvas = document.createElement("canvas");
  canvas.width = drawn.width;
  canvas.height = drawn.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error(t("Não foi possível desenhar o quadro"));
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(drawn, 0, 0);
  return canvas;
}

/** A one page PDF that holds the picture, sized so that 100% zoom looks like the board at 100%. */
function toPdf(canvas: HTMLCanvasElement, boardWidth: number): Blob {
  const picture = Uint8Array.from(atob(canvas.toDataURL("image/jpeg", 0.92).split(",")[1]), (char) => char.charCodeAt(0));
  // 0.75 points for each pixel of the board, which the canvas may draw with more or fewer of its own.
  const scale = Math.min((0.75 * boardWidth) / canvas.width, MAX_PAGE / Math.max(canvas.width, canvas.height));
  const width = (canvas.width * scale).toFixed(2);
  const height = (canvas.height * scale).toFixed(2);
  const content = `q ${width} 0 0 ${height} 0 0 cm /Board Do Q`;

  const encoder = new TextEncoder();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (part: string | Uint8Array<ArrayBuffer>): void => {
    const bytes = typeof part === "string" ? encoder.encode(part) : part;
    parts.push(bytes);
    length += bytes.length;
  };
  const object = (body: string, stream?: string | Uint8Array<ArrayBuffer>): void => {
    offsets.push(length);
    push(`${offsets.length} 0 obj\n${body}\n`);
    if (stream !== undefined) {
      push("stream\n");
      push(stream);
      push("\nendstream\n");
    }
    push("endobj\n");
  };

  push("%PDF-1.4\n");
  object("<< /Type /Catalog /Pages 2 0 R >>");
  object("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /XObject << /Board 5 0 R >> >> /Contents 4 0 R >>`);
  object(`<< /Length ${content.length} >>`, content);
  object(`<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${picture.length} >>`, picture);

  const start = length;
  push(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`);
  offsets.forEach((offset) => push(`${String(offset).padStart(10, "0")} 00000 n \n`));
  push(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`);
  return new Blob(parts, { type: "application/pdf" });
}

export async function exportBoard(
  stage: Konva.Stage,
  area: Area,
  format: BoardExportFormat,
  title: string,
  background: string,
): Promise<void> {
  const canvas = drawArea(stage, area, background);
  const blob = format === "pdf"
    ? toPdf(canvas, area.width + MARGIN * 2)
    : await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error(t("Não foi possível gerar a imagem do quadro"));
  downloadBlob(blob, fileName(title, format));
}
