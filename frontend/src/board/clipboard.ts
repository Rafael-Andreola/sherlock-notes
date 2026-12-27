import { t } from "../services/i18n";
import type { BoardElement } from "../models/domain";
import { isPinOrString } from "./pins";
import { textContent, textPrefs } from "./text-prefs";
import { alertDialog } from "../services/dialog";
import { type BoardContext, AUTO_TEXT_WIDTH, cloneElement } from "./context";

/** Copy, cut, paste and duplicate. */
export function createClipboard(board: BoardContext) {
  const { stage, stageContainer, signal, elements: renderedElements, nodes: renderedNodes } = board;

  /** Clipboard entry that stands for objects copied on the board. */
  const BOARD_COPY_TYPE = "application/x-sherlock-board";

  /** Longest text taken from the clipboard, the same as a capture keeps. */
  const MAX_PASTED_TEXT = 5000;

  let boardClipboard: BoardElement[] = [];

  /** Middle of what was copied, taken then because a cut removes it from the board. */
  let boardCopyMiddle = { x: 0, y: 0 };

  /** Written to the system clipboard on copy, to tell that nothing was copied since. */
  let boardCopyMark = "";

  async function pasteBoardClipboard(): Promise<void> {
    if (boardClipboard.length === 0) return;
    const point = board.view.getCanvasPosition() ?? board.view.viewCenter();
    await board.store.createCopies(boardClipboard, { x: point.x - boardCopyMiddle.x, y: point.y - boardCopyMiddle.y });
  }

  /** The selected elements that can be copied: pins, strings and old arrows are left out. */
  function copyableSelection(): BoardElement[] {
    return board.selection.ids().flatMap((id) => renderedElements.get(id) ?? [])
      .filter((element) => element.type !== "arrow" && !isPinOrString(element))
      // Copies are created in this order, so they overlap as the originals do.
      .sort((a, b) => (renderedNodes.get(a.id)?.zIndex() ?? 0) - (renderedNodes.get(b.id)?.zIndex() ?? 0));
  }

  /** Middle of the area the elements take on the board. */
  function middleOf(elements: BoardElement[]): { x: number; y: number } {
    const boxes = elements.flatMap(({ id }) =>
      renderedNodes.get(id)?.getClientRect({ relativeTo: stage, skipShadow: true }) ?? []);
    return {
      x: (Math.min(...boxes.map((box) => box.x)) + Math.max(...boxes.map((box) => box.x + box.width))) / 2,
      y: (Math.min(...boxes.map((box) => box.y)) + Math.max(...boxes.map((box) => box.y + box.height))) / 2,
    };
  }

  /** The copies take the selection, so the next Ctrl+D goes on from them. */
  async function duplicateSelection(): Promise<void> {
    const sources = copyableSelection();
    if (sources.length === 0) return;
    board.selection.set(await board.store.createCopies(sources, { x: 24, y: 24 }));
  }

  /** The image that a pasted photo would fill: the only one selected. */
  function pasteTarget(): BoardElement | undefined {
    const [id, ...others] = board.selection.ids();
    const element = id && others.length === 0 ? renderedElements.get(id) : undefined;
    return element?.type === "image" ? element : undefined;
  }

  /** Changes the photo and keeps the frame, filter, caption and cross. Label and folder belong to the photo, so they change with it. */
  async function replaceImage(id: string, src: string, about: Record<string, unknown>): Promise<void> {
    const image = new window.Image();
    image.src = src;
    try {
      await image.decode();
    } catch {
      void alertDialog(t("errors.addImage"));
      return;
    }
    // It may have been deleted while the new photo was loading.
    const element = renderedElements.get(id);
    if (!element) return;
    const before = cloneElement(element);
    const { label: _label, folder: _folder, ...kept } = element.content;
    element.content = { ...kept, ...about, src };
    // The longest side stays, with the proportions of the new photo.
    const scale = Math.max(element.width, element.height) / Math.max(image.naturalWidth, image.naturalHeight);
    element.width = Math.max(40, image.naturalWidth * scale);
    element.height = Math.max(40, image.naturalHeight * scale);
    board.store.rerenderObjectElement(element, before);
    board.store.refreshMentions();
  }

  function insertPastedImageSource(src: string, name: string): void {
    const image = new window.Image();
    image.onload = () => {
      const scale = Math.min(1, 320 / Math.max(image.naturalWidth, image.naturalHeight));
      const width = Math.max(40, image.naturalWidth * scale);
      const height = Math.max(40, image.naturalHeight * scale);
      const position = board.view.getCanvasPosition();
      const center = position ?? {
        x: (stage.width() / 2 - stage.x()) / stage.scaleX(),
        y: (stage.height() / 2 - stage.y()) / stage.scaleY(),
      };
      void board.store.createElement({
        type: "image",
        x: center.x - width / 2,
        y: center.y - height / 2,
        width,
        height,
        content: { src, name },
      });
    };
    image.src = src;
  }

  /** A text copied anywhere becomes a text object, with the look chosen for the next texts. */
  function insertPastedText(text: string): void {
    const size = board.texts.estimateTextSize(text, AUTO_TEXT_WIDTH, textPrefs.fontSize);
    const center = board.view.getCanvasPosition() ?? board.view.viewCenter();
    board.store.createElement({
      type: "text",
      x: center.x - size.width / 2,
      y: center.y - size.height / 2,
      ...size,
      content: { text, ...textContent() },
    }).catch((error) => {
      void alertDialog(error instanceof Error ? error.message : t("errors.addText"));
    });
  }

  /** Puts the selected objects in the board's clipboard; null when the event is not about them. */
  function copySelection(event: ClipboardEvent): BoardElement[] | null {
    if (stageContainer.getClientRects().length === 0 || !event.clipboardData) return null;
    const target = event.target;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || (target instanceof HTMLElement && target.isContentEditable)) {
      return null;
    }
    // Text marked on the page is copied as usual.
    if (window.getSelection()?.toString()) return null;

    const copied = copyableSelection();
    if (copied.length === 0) return null;

    event.preventDefault();
    boardClipboard = copied.map(cloneElement);
    boardCopyMiddle = middleOf(copied);
    boardCopyMark = `${Date.now()}-${Math.random()}`;
    event.clipboardData.setData(BOARD_COPY_TYPE, boardCopyMark);
    // What is written in the copied texts also goes as plain text, for a caption or another program.
    const written = copied.filter((element) => element.type === "text").map((element) => String(element.content.text ?? "")).join("\n");
    if (written) event.clipboardData.setData("text/plain", written);
    return copied;
  }

  /**
   * Copied objects stay here, and the system clipboard gets a mark of that copy. Whatever is
   * copied afterwards, a print for instance, replaces the mark and is what gets pasted.
   */
  window.addEventListener("copy", (event) => void copySelection(event), { signal });

  window.addEventListener("cut", (event) => {
    const cut = copySelection(event);
    if (cut) void board.store.deleteElements(cut.map(({ id }) => id));
  }, { signal });

  window.addEventListener("paste", (event) => {
    if (stageContainer.getClientRects().length === 0) return;
    const target = event.target;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || (target instanceof HTMLElement && target.isContentEditable)) {
      return;
    }

    const mark = event.clipboardData?.getData(BOARD_COPY_TYPE);
    // A mark left by another board has no objects to paste here, only its text, if any.
    if (mark && mark === boardCopyMark) {
      event.preventDefault();
      // A single copied photo fills another selected image; on itself, or with none selected, it is duplicated.
      const [copy, ...others] = boardClipboard;
      const filled = pasteTarget();
      if (copy?.type === "image" && others.length === 0 && filled && filled.id !== copy.id) {
        const { src, name, label, folder } = copy.content;
        void replaceImage(filled.id, String(src ?? ""), { name, label, folder });
      } else void pasteBoardClipboard();
      return;
    }

    // Text goes first, as in the capture: programs such as Word also put a picture of it.
    const text = event.clipboardData?.getData("text/plain").trim().slice(0, MAX_PASTED_TEXT);
    if (text) {
      event.preventDefault();
      insertPastedText(text);
      return;
    }

    const fileFromFiles = Array.from(event.clipboardData?.files ?? []).find((f) => f.type.startsWith("image/"));
    const item = Array.from(event.clipboardData?.items ?? []).find((clipboardItem) => clipboardItem.type.startsWith("image/"));
    const file = fileFromFiles ?? item?.getAsFile();
    const replaced = pasteTarget();
    const usePhoto = (src: string, name: string): void => {
      if (replaced) void replaceImage(replaced.id, src, { name });
      else insertPastedImageSource(src, name);
    };
    if (file) {
      event.preventDefault();
      const reader = new FileReader();
      reader.onload = () => {
        const src = String(reader.result ?? "");
        if (src) usePhoto(src, file.name);
      };
      reader.readAsDataURL(file);
      return;
    }

    if (window.sherlockDesktop?.readClipboardImage) {
      event.preventDefault();
      void window.sherlockDesktop.readClipboardImage().then((payload) => {
        if (payload?.src) usePhoto(payload.src, payload.name);
      });
    }
  }, { signal });

  return { pasteTarget, replaceImage, duplicateSelection };
}
