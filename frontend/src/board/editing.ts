import { t } from "../services/i18n";
import Konva from "konva";
import type { BoardElement } from "../models/domain";
import { isString } from "./pins";
import { openCaptionEditor } from "./caption-editor";
import { FRAME_FONT_SIZE, frameTitle, isFrame } from "./frames";
import { openTextEditor } from "./text-editor";
import { textPrefs } from "./text-prefs";
import { defaultColors } from "./nodes";
import { promptDialog } from "../services/dialog";
import { type BoardContext, PLACING_TOOLS, cloneElement } from "./context";

/** Editing what is written on the elements. */
export function createEditing(board: BoardContext) {
  const { stage, presses, signal, elements: renderedElements, nodes: renderedNodes, fontFamily: boardFontFamily } = board;

  function editCaption(element: BoardElement): void {
    const node = renderedNodes.get(element.id);
    const container = stage.container().parentElement;
    if (!node || !container) return;
    // A first caption takes the font chosen for the next texts.
    const fontFamily = !element.content.caption && !element.content.fontFamily ? textPrefs.fontFamily : "";
    openCaptionEditor({
      group: node as Konva.Group,
      element,
      style: { ...board.elementNodes.photoStyle(), ...(fontFamily ? { fontFamily } : {}) },
      container,
      onSave: (caption) => {
        board.store.changeElement(element, { content: { ...element.content, caption, ...(fontFamily ? { fontFamily } : {}) } });
        board.store.refreshMentions();
        board.selection.refresh();
      },
    });
  }

  function editText(element: BoardElement): void {
    const node = renderedNodes.get(element.id);
    if (!node) return;
    const fontSize = Number(element.content.fontSize ?? 18);
    // Without the handles around it, the editor's outline shows that the text can be typed in.
    board.store.select(null);
    openTextEditor(String(element.content.text ?? ""), node.getAbsolutePosition(), (text) => {
      if (!text.trim() || text.trim() === String(element.content.text ?? "").trim()) return;
      const before = cloneElement(element);
      element.content = { ...element.content, text: text.trim() };
      element.height = board.texts.estimateTextSize(text.trim(), element.width, fontSize).height;
      board.store.rerenderObjectElement(element, before);
    }, null, {
      transform: node.getAbsoluteTransform().getMatrix(),
      offset: { x: 8, y: 4 },
      fontSize,
      lineHeight: 1.35,
      width: board.texts.textWrapWidth(element) - 16,
      fontFamily: String(element.content.fontFamily || boardFontFamily),
      color: String(element.content.color ?? (board.darkTheme ? "#f7f8f4" : "#1d2520")),
      bold: element.content.bold === true,
      italic: element.content.italic === true,
      node,
    });
  }

  function editFrameTitle(element: BoardElement): void {
    const tag = (renderedNodes.get(element.id) as Konva.Group | undefined)?.findOne<Konva.Group>(".frame-tag");
    const title = tag?.findOne<Konva.Text>(".frame-title");
    if (!tag || !title) return;
    openTextEditor(frameTitle(element), title.getAbsolutePosition(), (text) => {
      const name = text.replace(/\s+/g, " ").trim().slice(0, 60);
      // The element may have been deleted or drawn again while typing.
      const current = renderedElements.get(element.id);
      if (!current || !name || name === frameTitle(current)) return;
      const before = cloneElement(current);
      current.content = { ...current.content, title: name };
      board.store.rerenderObjectElement(current, before);
    }, null, {
      transform: title.getAbsoluteTransform().getMatrix(),
      offset: { x: 0, y: 0 },
      fontSize: FRAME_FONT_SIZE,
      lineHeight: 1,
      fontFamily: boardFontFamily,
      color: defaultColors(board.darkTheme).ink,
      bold: true,
      node: tag,
    });
    // Typing replaces the whole name.
    stage.container().parentElement?.querySelector<HTMLTextAreaElement>(".inline-text-editor textarea")?.select();
  }

  async function createFrame(x: number, y: number, width: number, height: number): Promise<void> {
    const frame = await board.store.createElement({ type: "shape", x, y, width, height, content: { shape: "frame", title: t("tools.frame") } });
    if (frame) editFrameTitle(frame);
  }

  async function editLabel(element: BoardElement): Promise<void> {
    const current = String(element.content.label ?? "");
    const label = await promptDialog({
      title: t("object.label"),
      message: t("images.labelField"),
      confirmLabel: t("common.save"),
      value: current,
      maxLength: 60,
    });
    if (label === null || label === current) return;
    board.store.setImage(element.content.src, { label });
    window.dispatchEvent(new CustomEvent("app-feedback", { detail: t("images.labelSaved") }));
  }

  async function editStringText(element: BoardElement): Promise<void> {
    const current = String(element.content.label ?? "");
    const label = await promptDialog({
      title: t("object.stringText"),
      message: t("object.stringTextField"),
      confirmLabel: t("common.save"),
      value: current,
      maxLength: 60,
    });
    // The string may have gone while the dialog was open.
    const string = renderedElements.get(element.id);
    if (label === null || label === current || !string) return;
    const before = cloneElement(string);
    // A first text takes the font chosen for the next texts.
    const fontFamily = !current && !string.content.fontFamily ? textPrefs.fontFamily : "";
    string.content = { ...string.content, label, ...(fontFamily ? { fontFamily } : {}) };
    board.store.rerenderObjectElement(string, before);
  }

  window.addEventListener("board-set-image", (event) => {
    const { src, change } = (event as CustomEvent<{ src: string; change: { label?: string; folder?: string } }>).detail;
    board.store.setImage(src, change);
  }, { signal });

  stage.on("dblclick dbltap", (event) => {
    if ("button" in event.evt && event.evt.button > 0) return;
    if (event.target === stage) {
      // With the select tool, a double click on an empty area is a shortcut for writing there.
      const position = board.view.getCanvasPosition();
      if (position && board.activeTool === "select" && presses.isDoubleClick() && !event.evt.ctrlKey && !event.evt.metaKey) board.pointerInput.writeText(position);
      return;
    }

    if (!["select", ...PLACING_TOOLS].includes(board.activeTool) || (event.target as Konva.Node).getAttr("clickable")) return;
    // Parts of an element may have names of their own, so the element is the ancestor named by an id.
    const targetElement = event.target.findAncestor((ancestor: Konva.Node) => renderedElements.has(ancestor.name()), true) ?? event.target;
    const element = renderedElements.get(targetElement.name());
    if (element?.type === "image") {
      editCaption(element);
      return;
    }
    if (element && isString(element)) void editStringText(element);
    else if (element?.type === "text") editText(element);
    else if (element && isFrame(element)) editFrameTitle(element);
  });

  return { editCaption, editText, editFrameTitle, createFrame, editLabel, editStringText };
}
