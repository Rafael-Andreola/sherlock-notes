import { t } from "../services/i18n";
import { acceptImageDrop, type PlacedImage } from "./file-drop";
import { CAPTURE_TYPE, PLACE_EVENT, inboxBridge, type Capture } from "../services/inbox";
import { textContent, textPrefs } from "./text-prefs";
import { alertDialog } from "../services/dialog";
import { type BoardContext, AUTO_TEXT_WIDTH } from "./context";

/** What arrives on the board from outside: dropped images and captures of the inbox. */
export function createIncoming(board: BoardContext) {
  const { stage, stageContainer, signal } = board;

  /** All the images of one drop are undone together. */
  async function addDroppedImages(images: PlacedImage[]): Promise<void> {
    const elementIds: string[] = [];
    try {
      for (const { src, name, x, y, width, height } of images) {
        const created = await board.store.createElement({ type: "image", x, y, width, height, content: { src, name } }, false);
        if (created) elementIds.push(created.id);
      }
    } catch (caught) {
      void alertDialog(caught instanceof Error ? caught.message : t("errors.addImage"));
    }
    if (elementIds.length > 0) board.history.pushUndo({ kind: "create", elementIds });
  }

  /** Captures being placed, so a double click does not place one twice. */
  const placing = new Set<string>();

  /** Puts a capture of the inbox on the board, centered on the point, and takes it from the inbox. */
  async function placeCapture(capture: Capture, point: { x: number; y: number }): Promise<void> {
    if (placing.has(capture.id)) return;
    placing.add(capture.id);
    try {
      let payload: Parameters<typeof board.store.createElement>[0];
      if (capture.kind === "text") {
        const text = capture.text ?? "";
        const size = board.texts.estimateTextSize(text, AUTO_TEXT_WIDTH, textPrefs.fontSize);
        payload = { type: "text", x: point.x - size.width / 2, y: point.y - size.height / 2, ...size, content: { text, ...textContent() } };
      } else {
        const image = new window.Image();
        image.src = capture.src ?? "";
        await image.decode();
        const scale = Math.min(1, 320 / Math.max(image.naturalWidth, image.naturalHeight));
        const width = Math.max(40, image.naturalWidth * scale);
        const height = Math.max(40, image.naturalHeight * scale);
        payload = { type: "image", x: point.x - width / 2, y: point.y - height / 2, width, height, content: { src: capture.src, name: capture.name } };
      }
      const created = await board.store.createElement(payload, false);
      if (!created) return;
      board.history.pushUndo({ kind: "create", elementIds: [created.id], captureId: capture.id });
      await inboxBridge()?.setPlaced(capture.id, true);
    } catch (caught) {
      void alertDialog(caught instanceof Error ? caught.message : t("errors.placeCapture"));
    } finally {
      placing.delete(capture.id);
    }
  }

  window.addEventListener(PLACE_EVENT, (event) => {
    void placeCapture((event as CustomEvent<Capture>).detail, board.view.viewCenter());
  }, { signal });

  const dropTarget = stageContainer.parentElement ?? stageContainer;

  const carriesCapture = (event: DragEvent): boolean => event.dataTransfer?.types.includes(CAPTURE_TYPE) ?? false;

  dropTarget.addEventListener("dragover", (event) => {
    if (carriesCapture(event)) event.preventDefault();
  }, { signal });

  dropTarget.addEventListener("drop", (event) => {
    if (!carriesCapture(event)) return;
    event.preventDefault();
    const id = event.dataTransfer?.getData(CAPTURE_TYPE);
    stage.setPointersPositions(event);
    const point = board.view.getCanvasPosition();
    if (!point) return;
    void inboxBridge()?.list().then((captures) => {
      const capture = captures.find((item) => item.id === id);
      if (capture) return placeCapture(capture, point);
    });
  }, { signal });

  acceptImageDrop({
    stage,
    target: stageContainer.parentElement ?? stageContainer,
    isEnabled: () => true,
    onDrop: (images) => void addDroppedImages(images),
    onRefused: (message) => window.dispatchEvent(new CustomEvent("app-feedback", { detail: message })),
    signal: signal,
  });
}
