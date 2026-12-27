import { t } from "../services/i18n";
import type { BoardElement } from "../models/domain";
import { inboxBridge } from "../services/inbox";
import { alertDialog } from "../services/dialog";
import { type BoardContext, cloneElement, type UndoAction } from "./context";

/** Undo and redo of the changes made to the board. */
export function createHistory(board: BoardContext) {
  const { elements: renderedElements } = board;

  const undoStack: UndoAction[] = [];

  const redoStack: UndoAction[] = [];

  function pushUndo(action: UndoAction): void {
    // A new change starts another path; what was undone can no longer be redone.
    redoStack.length = 0;
    undoStack.push(action);
    if (undoStack.length > 50) undoStack.shift();
  }

  let openUpdates: BoardElement[] | null = null;

  /** Changes made in the same tick, such as a group move, are undone together. */
  function recordUpdate(before: BoardElement): void {
    if (!openUpdates) {
      openUpdates = [];
      pushUndo({ kind: "update", befores: openUpdates });
      queueMicrotask(() => { openUpdates = null; });
    }
    openUpdates.push(before);
  }

  /** Reverts an action and returns the one that reverts the reversal, for the other stack. */
  async function revert(action: UndoAction): Promise<UndoAction> {
    if (action.kind === "create") {
      const removed: BoardElement[] = [];
      // An element may already be gone together with an earlier one.
      for (const id of action.elementIds) removed.push(...await board.store.rechangeElement(id));
      board.pins.render();
      board.selection.refresh();
      if (action.captureId) await inboxBridge()?.setPlaced(action.captureId, false);
      return { kind: "delete", elements: removed.sort((a, b) => a.z_index - b.z_index), captureId: action.captureId };
    }

    if (action.kind === "delete") {
      for (const element of action.elements) await board.store.restoreElement(element);
      if (action.captureId) await inboxBridge()?.setPlaced(action.captureId, true);
      return { kind: "create", elementIds: action.elements.map(({ id }) => id), captureId: action.captureId };
    }

    const current: BoardElement[] = [];
    [...action.befores].reverse().forEach((before) => {
      const element = renderedElements.get(before.id);
      if (!element) return;
      current.push(cloneElement(element));
      const { x, y, width, height, rotation, z_index, content } = before;
      Object.assign(element, { x, y, width, height, rotation, z_index, content });
      board.store.redrawElement(element);
      void board.persistence.persistElement(element);
    });
    board.store.restack();
    board.arrows.refreshLinkedArrows();
    board.store.refreshMentions();
    return { kind: "update", befores: current };
  }

  let history: Promise<void> = Promise.resolve();

  /** Takes the last action of one stack to the other. Keys held down are handled one at a time. */
  function stepHistory(from: UndoAction[], to: UndoAction[]): void {
    history = history.then(async () => {
      const action = from.pop();
      if (action) to.push(await revert(action));
    }).catch((error) => {
      void alertDialog(error instanceof Error ? error.message : t("errors.undo"));
    });
  }

  const undo = (): void => stepHistory(undoStack, redoStack);
  const redo = (): void => stepHistory(redoStack, undoStack);
  /** Whether nothing was recorded after this action, so it can still grow. */
  const isLast = (action: UndoAction): boolean => undoStack[undoStack.length - 1] === action;

  return { pushUndo, recordUpdate, undo, redo, isLast };
}
