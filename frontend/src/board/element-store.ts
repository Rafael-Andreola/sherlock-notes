import { msg, t, type MessageKey } from "../services/i18n";
import type { BoardElement } from "../models/domain";
import { apiRequest } from "../services/api";
import { isPinOrString, withDependents } from "./pins";
import { frameTitle, isFrame, orderFrames } from "./frames";
import { textPrefs } from "./text-prefs";
import { markdownToPlainText } from "../services/markdown";
import { type BoardContext, cloneElement } from "./context";

/** Creates, changes and removes the elements of the board. */
export function createElementStore(board: BoardContext) {
  const { auth, headers, layer, elements: renderedElements, nodes: renderedNodes } = board;

  /** Puts the items on screen in the order of their layers, which is how the board opens. */
  function restack(): void {
    [...renderedNodes]
      .sort(([a, first], [b, second]) =>
        (renderedElements.get(a)!.z_index - renderedElements.get(b)!.z_index) || (first.zIndex() - second.zIndex()))
      .forEach(([, node]) => node.moveToTop());
    orderFrames(layer);
    layer.batchDraw();
  }

  /** Brings the items in front of all the others or sends them behind, keeping their order among themselves. */
  function moveInStack(ids: string[], toFront: boolean): void {
    // Frames always stay behind, and pins and strings always on top.
    const stack = [...renderedElements.values()]
      .filter((element) => !isFrame(element) && !isPinOrString(element) && renderedNodes.has(element.id))
      .sort((a, b) => renderedNodes.get(a.id)!.zIndex() - renderedNodes.get(b.id)!.zIndex());
    const moving = stack.filter((element) => ids.includes(element.id));
    const there = toFront ? stack.slice(-moving.length) : stack.slice(0, moving.length);
    if (moving.length === 0 || moving.every((element) => there.includes(element))) return;
    const layers = stack.map((element) => element.z_index);
    const base = toFront ? Math.max(...layers) + 1 : Math.min(...layers) - moving.length;
    moving.forEach((element, index) => changeElement(element, { z_index: base + index }));
    restack();
  }

  function select(id: string | null): void {
    board.selection.set(id ? [id] : []);
  }

  function addElement(element: BoardElement): void {
    renderedElements.set(element.id, element);
    if (isPinOrString(element)) board.pins.render();
    else board.elementNodes.renderElement(element);
    layer.draw();
    updateEmptyHint();
  }

  function updateEmptyHint(): void {
    const hint = document.querySelector<HTMLElement>("#board-empty");
    if (hint) hint.hidden = renderedElements.size > 0;
  }

  /** Draws the element again in the same stacking position. */
  function redrawElement(element: BoardElement): void {
    const existing = renderedNodes.get(element.id);
    if (existing) {
      const zIndex = existing.zIndex();
      existing.destroy();
      board.elementNodes.renderElement(element).zIndex(zIndex);
      orderFrames(layer);
    }
    board.pins.render();
    board.selection.refresh();
  }

  async function rechangeElement(elementId: string): Promise<BoardElement[]> {
    const removed = withDependents(renderedElements.values(), elementId);
    if (removed.length === 0) return [];
    // Queued saves of removed elements would fail.
    removed.forEach(({ id }) => board.persistence.forget(id));
    await apiRequest<void>(`/api/board/elements/${elementId}?session_id=${auth.session.id}`, {
      method: "DELETE",
      headers,
    });
    removed.forEach(({ id }) => {
      renderedNodes.get(id)?.destroy();
      renderedNodes.delete(id);
      renderedElements.delete(id);
    });
    updateEmptyHint();
    return removed.map(cloneElement);
  }

  async function deleteElements(elementIds: string[]): Promise<void> {
    const removed: BoardElement[] = [];
    try {
      // An element may already be gone together with an earlier one.
      for (const id of elementIds) removed.push(...await rechangeElement(id));
    } finally {
      if (removed.length > 0) board.history.pushUndo({ kind: "delete", elements: removed.sort((a, b) => a.z_index - b.z_index) });
      board.pins.render();
      select(null);
    }
  }

  function changeElement(element: BoardElement, change: Partial<BoardElement>): void {
    board.history.recordUpdate(cloneElement(element));
    Object.assign(element, change);
    void board.persistence.persistElement(element);
  }

  async function createElement(payload: {
    type: BoardElement["type"];
    x: number;
    y: number;
    width: number;
    height: number;
    content: Record<string, unknown>;
  }, undoable = true): Promise<BoardElement | null> {
    // A new photo takes the font chosen for the next texts, so its caption is born with it. Copies keep theirs.
    const { type, content } = payload;
    const fontFamily = type === "image" && !content.caption && !content.fontFamily ? textPrefs.fontFamily : "";
    const element = await apiRequest<BoardElement>(
      `/api/board/elements?session_id=${auth.session.id}`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          type: payload.type,
          x: payload.x,
          y: payload.y,
          width: payload.width,
          height: payload.height,
          rotation: 0,
          z_index: Math.max(-1, ...[...renderedElements.values()].map((item) => item.z_index)) + 1,
          content: fontFamily ? { ...content, fontFamily } : content,
        }),
      },
    );
    addElement(element);
    if (undoable) board.history.pushUndo({ kind: "create", elementIds: [element.id] });
    return element;
  }

  /** Brings back a deleted element with the same id, so its links keep working. */
  async function restoreElement(element: BoardElement): Promise<void> {
    addElement(await apiRequest<BoardElement>(`/api/board/elements?session_id=${auth.session.id}`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        id: element.id,
        type: element.type,
        x: element.x,
        y: element.y,
        width: element.width,
        height: element.height,
        rotation: element.rotation,
        z_index: element.z_index,
        content: element.content,
      }),
    }));
    restack();
  }

  function rerenderObjectElement(element: BoardElement, before: BoardElement = cloneElement(element)): void {
    redrawElement(element);
    board.history.recordUpdate(before);
    void board.persistence.persistElement(element);
    board.arrows.refreshLinkedArrows();
    refreshMentions(element.id);
  }

  /** New elements like the given ones, moved by `offset` and undone together. */
  async function createCopies(sources: BoardElement[], offset: { x: number; y: number }): Promise<string[]> {
    const copyIds: string[] = [];
    for (const source of sources) {
      const copy = await createElement({
        type: source.type,
        x: source.x + offset.x,
        y: source.y + offset.y,
        width: source.width,
        height: source.height,
        content: cloneElement(source).content,
      }, false);
      if (copy) copyIds.push(copy.id);
      if (copy && source.rotation) {
        copy.rotation = source.rotation;
        redrawElement(copy);
        void board.persistence.persistElement(copy);
      }
    }
    if (copyIds.length > 0) board.history.pushUndo({ kind: "create", elementIds: copyIds });
    return copyIds;
  }

  /** A short name for an element: its caption or first line, otherwise what kind of thing it is. */
  function elementLabel(element: BoardElement): string {
    const { label, caption, text, shape } = element.content;
    const own = isFrame(element) ? frameTitle(element)
      : element.type === "image" || shape === "string" ? String(label || caption || "")
      // Mentions inside are dropped, so two texts naming each other cannot nest.
      : element.type === "text" ? markdownToPlainText(String(text ?? "").replace(/#[A-Za-z0-9_-]{16,36}/g, "")).split("\n")[0]
      : "";
    const name = own.replace(/[[\]()]/g, "").trim();
    if (name) return name.length > 30 ? `${name.slice(0, 29)}…` : name;
    if (shape === "pin") return t("kinds.pin");
    if (shape === "string") return t("kinds.string");
    const kinds: Record<string, MessageKey> = { image: msg("kinds.image"), text: msg("kinds.text"), shape: msg("kinds.shape"), drawing: msg("kinds.drawing") };
    return t(kinds[element.type] ?? msg("kinds.item"));
  }

  /** What a link to the element reads as; null when it is no longer on the board. */
  function mentionName(id: string): string | null {
    const target = renderedElements.get(id);
    return target ? elementLabel(target) : null;
  }

  /** Draws again the texts that read the name of another element. */
  function refreshMentions(except?: string): void {
    renderedElements.forEach((element) => {
      if (element.type === "text" && element.id !== except && String(element.content.text ?? "").includes("#")) {
        redrawElement(element);
      }
    });
    layer.draw();
  }

  /** Label and folder belong to the image, so every copy of it on the board gets the change. */
  function setImage(src: unknown, change: { label?: string; folder?: string }): void {
    renderedElements.forEach((element) => {
      if (element.type === "image" && element.content.src === src) {
        changeElement(element, { content: { ...element.content, ...change } });
      }
    });
    refreshMentions();
  }

  return { restack, moveInStack, select, addElement, updateEmptyHint, redrawElement, rechangeElement, deleteElements, changeElement, createElement, restoreElement, rerenderObjectElement, createCopies, elementLabel, mentionName, refreshMentions, setImage };
}
