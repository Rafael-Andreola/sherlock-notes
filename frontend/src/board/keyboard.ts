import { isPinOrString, isString } from "./pins";
import { carriedByFrames } from "./frames";
import { announceTool, toolForKey } from "./shortcuts";
import { shapePrefs } from "./shape-prefs";
import { type BoardContext, cloneElement, type UndoAction } from "./context";

/** Keyboard shortcuts of the board. */
export function createKeyboard(board: BoardContext) {
  const { stage, stageContainer, signal, elements: renderedElements, nodes: renderedNodes } = board;

  const { toolMenu, toolMenuButton, objectContextMenu } = board.menus;

  const ARROW_KEYS: Record<string, [number, number]> = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  };

  function selectAll(): void {
    // Picking the tool clears the selection, so it goes first.
    if (board.activeTool !== "select") toolMenu?.querySelector<HTMLButtonElement>('[data-tool="select"]')?.click();
    board.selection.set(renderedElements.keys());
  }

  /** The move that a held arrow key is still adding to. */
  let nudge: UndoAction | null = null;

  /** Moves the selection with the arrow keys; holding a key down is undone at once. */
  function nudgeSelection(dx: number, dy: number, held: boolean): void {
    const moving = new Set(board.selection.ids());
    carriedByFrames(renderedElements.values(), moving, (element) =>
      renderedNodes.get(element.id)?.getClientRect({ relativeTo: stage, skipShadow: true }) ?? null)
      .forEach((id) => moving.add(id));
    const elements = [...moving].flatMap((id) => renderedElements.get(id) ?? [])
      // A string follows its pins, and a pin stuck in an item follows the item.
      .filter((element) => !isString(element)
        && !(isPinOrString(element) && renderedElements.has(String(element.content.target_id))));
    if (elements.length === 0) return;

    if (!held || !nudge || !board.history.isLast(nudge)) {
      nudge = { kind: "update", befores: elements.map(cloneElement) };
      board.history.pushUndo(nudge);
    }
    elements.forEach((element) => {
      element.x += dx;
      element.y += dy;
      (renderedNodes.get(element.id) ?? board.pins.getPinNode(element.id))?.position({ x: element.x, y: element.y });
      void board.persistence.persistElement(element);
    });
    board.arrows.refreshLinkedArrows();
    board.pins.refresh();
  }

  window.addEventListener("keydown", (event) => {
    if (stageContainer.getClientRects().length === 0) return;
    if (event.key === "Escape") {
      // The first press only cancels what is open; the next one leaves the tool.
      const menuOpen = objectContextMenu?.hidden === false || toolMenu?.hidden === false;
      board.menus.closeObjectContextMenu();
      if (toolMenu) toolMenu.hidden = true;
      toolMenuButton?.setAttribute("aria-expanded", "false");
      if (board.pins.cancelString() || menuOpen) {
        event.preventDefault();
        return;
      }
      if (board.activeTool === "select") return;
    }
    const target = event.target;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement
      || (target instanceof HTMLElement && target.isContentEditable)) {
      return;
    }

    const key = event.key.toLowerCase();
    // A dialog or the help page on top keeps the keyboard.
    if (document.querySelector('[aria-modal="true"]')) return;
    if ((event.ctrlKey || event.metaKey) && (key === "z" || key === "y")) {
      event.preventDefault();
      // Ctrl+Y or Ctrl+Shift+Z redoes.
      if (key === "y" || event.shiftKey) board.history.redo();
      else board.history.undo();
      return;
    }

    let tool = toolForKey(event);
    if (tool === "rect" || tool === "circle") {
      shapePrefs.kind = tool;
      tool = "shape";
    }
    const toolButton = tool ? toolMenu?.querySelector<HTMLButtonElement>(`[data-tool="${tool}"]`) : null;
    if (tool && toolButton) {
      event.preventDefault();
      toolButton.click();
      announceTool(tool);
      return;
    }

    if ((event.ctrlKey || event.metaKey) && !event.altKey && (key === "a" || key === "d")) {
      event.preventDefault();
      if (key === "a") selectAll();
      else if (!event.repeat) void board.clipboard.duplicateSelection();
      return;
    }

    if ((event.ctrlKey || event.metaKey) && !event.altKey && (key === "]" || key === "[")) {
      event.preventDefault();
      board.store.moveInStack(board.selection.ids(), key === "]");
      return;
    }

    const arrow = ARROW_KEYS[event.key];
    if (arrow && !event.ctrlKey && !event.metaKey && !event.altKey && board.selection.ids().length > 0) {
      event.preventDefault();
      const step = event.shiftKey ? 10 : 1;
      nudgeSelection(arrow[0] * step, arrow[1] * step, event.repeat);
      return;
    }

    if (event.key !== "Delete" && event.key !== "Backspace") return;

    if (board.selection.ids().length === 0) return;
    event.preventDefault();
    void board.store.deleteElements(board.selection.ids());
  }, { signal });
}
