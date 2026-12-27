import type Konva from "konva";
import type { AuthData, BoardElement } from "../models/domain";
import type { PinLayer } from "./pins";
import type { Selection } from "./selection";
import type { PressTracker } from "./pointer";
import type { createClipboard } from "./clipboard";
import type { createEditing } from "./editing";
import type { createElementNodes } from "./element-nodes";
import type { createElementStore } from "./element-store";
import type { createHistory } from "./history";
import type { createLinkedArrows } from "./linked-arrows";
import type { createMenus } from "./menus";
import type { createPersistence } from "./persistence";
import type { createPointerInput } from "./pointer-input";
import type { createTextNodes } from "./text-nodes";
import type { createView } from "./view";

export const MIN_TEXT_WIDTH = 80;
/** Until resized by hand, a text box is as wide as its content, up to this. */
export const AUTO_TEXT_WIDTH = 320;
export const CORNER_ANCHORS = ["top-left", "top-right", "bottom-left", "bottom-right"];
/** Tools that create where the board is pressed; a drag sets the size. */
export const PLACING_TOOLS = ["text", "shape", "frame"];

// `captureId` marks the placement of a capture, so undoing it brings the capture back to the inbox.
export type UndoAction =
  | { kind: "create"; elementIds: string[]; captureId?: string }
  | { kind: "delete"; elements: BoardElement[]; captureId?: string }
  | { kind: "update"; befores: BoardElement[] };

export function cloneElement(element: BoardElement): BoardElement {
  return {
    ...element,
    content: JSON.parse(JSON.stringify(element.content)) as Record<string, unknown>,
  };
}

/**
 * What the parts of an open board share. The parts call each other through it, so it is filled
 * while the board is set up: a part may only use another one after that, not while being created.
 */
export interface BoardContext {
  auth: AuthData;
  headers: { Authorization: string };
  stage: Konva.Stage;
  stageContainer: HTMLDivElement;
  layer: Konva.Layer;
  transformer: Konva.Transformer;
  presses: PressTracker;
  /** Aborted when the board closes, which removes the listeners outside of it. */
  signal: AbortSignal;
  elements: Map<string, BoardElement>;
  nodes: Map<string, Konva.Node>;
  fontFamily: string;
  darkTheme: boolean;
  activeTool: string;

  history: ReturnType<typeof createHistory>;
  persistence: ReturnType<typeof createPersistence>;
  texts: ReturnType<typeof createTextNodes>;
  arrows: ReturnType<typeof createLinkedArrows>;
  store: ReturnType<typeof createElementStore>;
  pins: PinLayer;
  selection: Selection;
  editing: ReturnType<typeof createEditing>;
  menus: ReturnType<typeof createMenus>;
  view: ReturnType<typeof createView>;
  pointerInput: ReturnType<typeof createPointerInput>;
  clipboard: ReturnType<typeof createClipboard>;
  /** Draws the elements; `nodes` is the map of what is drawn. */
  elementNodes: ReturnType<typeof createElementNodes>;
}
