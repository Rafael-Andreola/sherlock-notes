import { t } from "../services/i18n";
import type { BoardElement } from "../models/domain";
import { exportBoard, type Area, type BoardExportFormat } from "./export";
import { alertDialog } from "../services/dialog";
import { type BoardContext } from "./context";

/** Zoom, position and picture of the board. */
export function createView(board: BoardContext) {
  const { auth, stage, signal, elements: renderedElements, nodes: renderedNodes } = board;

  const MIN_SCALE = 0.1;

  const MAX_SCALE = 4;

  const clampScale = (scale: number): number => Math.max(MIN_SCALE, Math.min(MAX_SCALE, scale));

  const zoomLevel = document.querySelector<HTMLButtonElement>("#zoom-level");

  function getCanvasPosition(): { x: number; y: number } | null {
    const position = stage.getRelativePointerPosition();
    return position ? { x: position.x, y: position.y } : null;
  }

  const viewCenter = (): { x: number; y: number } => ({
    x: (stage.width() / 2 - stage.x()) / stage.scaleX(),
    y: (stage.height() / 2 - stage.y()) / stage.scaleY(),
  });

  function setView(scale: number, position: { x: number; y: number }): void {
    stage.scale({ x: scale, y: scale });
    stage.position(position);
    if (zoomLevel) zoomLevel.textContent = `${Math.round(scale * 100)}%`;
    stage.batchDraw();
  }

  /** Zooms keeping the given screen point in place. */
  function zoomTo(scale: number, anchor = { x: stage.width() / 2, y: stage.height() / 2 }): void {
    const oldScale = stage.scaleX();
    const next = clampScale(scale);
    const point = { x: (anchor.x - stage.x()) / oldScale, y: (anchor.y - stage.y()) / oldScale };
    setView(next, { x: anchor.x - point.x * next, y: anchor.y - point.y * next });
  }

  /** Centers the board on an element and selects it. */
  function goToElement(id: string): void {
    const node = renderedNodes.get(id) ?? board.pins.getPinNode(id);
    if (!node) {
      window.dispatchEvent(new CustomEvent("app-feedback", { detail: t("board.gone") }));
      return;
    }
    stage.container().style.cursor = "";
    const box = node.getClientRect({ relativeTo: stage, skipShadow: true });
    const scale = clampScale(Math.min(1, (stage.width() - 160) / box.width, (stage.height() - 180) / box.height));
    setView(scale, {
      x: stage.width() / 2 - (box.x + box.width / 2) * scale,
      y: stage.height() / 2 - (box.y + box.height / 2) * scale,
    });
    board.store.select(id);
  }

  /** Where each element is, in board coordinates. */
  function contentBoxes(skipShadow: boolean): Area[] {
    const boxesOf = (elements: BoardElement[]) => elements.flatMap(({ id }) => {
      const node = renderedNodes.get(id) ?? board.pins.getPinNode(id);
      const box = node?.getClientRect({ relativeTo: stage, skipShadow });
      return box && [box.x, box.y, box.width, box.height].every((value) => Math.abs(value) < 1e6) ? [box] : [];
    });
    const all = [...renderedElements.values()];
    // The arrow tool is gone and some old arrows were saved far from everything, so they only
    // count when the board has nothing else.
    let boxes = boxesOf(all.filter((element) => element.type !== "arrow"));
    if (boxes.length === 0) boxes = boxesOf(all);
    return boxes;
  }

  /** The smallest area that holds all the boxes. */
  function boundsOf(boxes: Area[]): Area {
    const x = Math.min(...boxes.map((box) => box.x));
    const y = Math.min(...boxes.map((box) => box.y));
    return {
      x,
      y,
      width: Math.max(1, Math.max(...boxes.map((box) => box.x + box.width)) - x),
      height: Math.max(1, Math.max(...boxes.map((box) => box.y + box.height)) - y),
    };
  }

  function fitAll(): void {
    const boxes = contentBoxes(true);
    if (boxes.length === 0) {
      setView(1, { x: 0, y: 0 });
      return;
    }
    const { x: left, y: top, width, height } = boundsOf(boxes);
    // Leaves room for the toolbar on the left and the zoom buttons at the bottom.
    const margin = { left: 76, right: 32, top: 32, bottom: 72 };
    const freeWidth = stage.width() - margin.left - margin.right;
    const freeHeight = stage.height() - margin.top - margin.bottom;
    const wanted = Math.min(1, freeWidth / width, freeHeight / height);
    const scale = clampScale(wanted);
    let center = { x: left + width / 2, y: top + height / 2 };
    if (wanted < MIN_SCALE) {
      // Too spread out to fit: the middle of the area may be empty, so go where most items are.
      const median = (values: number[]): number => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
      center = {
        x: median(boxes.map((box) => box.x + box.width / 2)),
        y: median(boxes.map((box) => box.y + box.height / 2)),
      };
    }
    setView(scale, {
      x: margin.left + freeWidth / 2 - center.x * scale,
      y: margin.top + freeHeight / 2 - center.y * scale,
    });
  }

  /** Saves a picture of the whole board, without the selection marks. */
  async function saveBoard(format: BoardExportFormat): Promise<void> {
    const boxes = contentBoxes(false);
    if (boxes.length === 0) {
      window.dispatchEvent(new CustomEvent("app-feedback", { detail: t("board.isEmpty") }));
      return;
    }
    const selected = board.selection.ids();
    board.pins.cancelString();
    board.store.select(null);
    // The picture is drawn before the first pause, so the selection comes back at once.
    const saved = exportBoard(stage, boundsOf(boxes), format, `${auth.session.name} - quadro`, board.darkTheme ? "#171c18" : "#ecebe4");
    board.selection.set(selected);
    await saved;
  }

  window.addEventListener("board-go-to", (event) => goToElement((event as CustomEvent<string>).detail), { signal });

  window.addEventListener("board-export", (event) => {
    saveBoard((event as CustomEvent<BoardExportFormat>).detail).catch((error) => {
      void alertDialog(error instanceof Error ? error.message : t("export.failed"));
    });
  }, { signal });

  const onClick = (selector: string, handler: () => void): void => {
    document.querySelector(selector)?.addEventListener("click", handler, { signal });
  };

  onClick("#zoom-in", () => zoomTo(stage.scaleX() * 1.2));

  onClick("#zoom-out", () => zoomTo(stage.scaleX() / 1.2));

  onClick("#zoom-level", () => zoomTo(1));

  onClick("#zoom-fit", fitAll);

  stage.on("wheel", (event) => {
    event.evt.preventDefault();
    const pointer = stage.getPointerPosition();
    if (!pointer) return;
    zoomTo(event.evt.deltaY > 0 ? stage.scaleX() / 1.08 : stage.scaleX() * 1.08, pointer);
  });

  return { getCanvasPosition, viewCenter, goToElement, clampScale, setView, zoomTo, fitAll };
}
