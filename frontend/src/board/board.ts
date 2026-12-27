import Konva from "konva";
import type { AuthData, Board, BoardElement } from "../models/domain";
import { apiRequest } from "../services/api";
import { boardFontsReady } from "../services/fonts";
import { t } from "../services/i18n";
import { attachAutoPan } from "./auto-pan";
import { createClipboard } from "./clipboard";
import { CORNER_ANCHORS, type BoardContext } from "./context";
import { createEditing } from "./editing";
import { createElementNodes } from "./element-nodes";
import { createElementStore } from "./element-store";
import { carriedByFrames, isFrame, orderFrames } from "./frames";
import { createHistory } from "./history";
import { createIncoming } from "./incoming";
import { createKeyboard } from "./keyboard";
import { createLinkedArrows } from "./linked-arrows";
import { createMenus } from "./menus";
import { boardFont, defaultColors, isDarkTheme } from "./nodes";
import { createPersistence } from "./persistence";
import { createPinLayer, isPinOrString } from "./pins";
import { attachMiddlePan, trackPresses } from "./pointer";
import { createPointerInput } from "./pointer-input";
import { createSelection } from "./selection";
import { createTextNodes } from "./text-nodes";
import { createView } from "./view";

const boardThemeCallbacks = new Set<(dark: boolean) => void>();

export function setBoardTheme(dark: boolean): void {
  boardThemeCallbacks.forEach((callback) => callback(dark));
}

/** Returns a function that releases the board and its global listeners. */
export async function initializeBoard(auth: AuthData): Promise<(() => void) | undefined> {
  const stageContainer = document.querySelector<HTMLDivElement>("#board-stage");
  if (!stageContainer) return;

  const saved = await apiRequest<Board>(`/api/board?session_id=${auth.session.id}`, {
    headers: { Authorization: `Bearer ${auth.token}` },
  }).catch(() => null);
  await boardFontsReady;

  if (!saved) {
    stageContainer.textContent = t("board.loadFailed");
    return;
  }

  const stage = new Konva.Stage({
    container: stageContainer,
    width: stageContainer.clientWidth,
    height: stageContainer.clientHeight,
  });
  const layer = new Konva.Layer();
  stage.add(layer);
  // A frame, shape or text being sized, a freehand line, an area selection or a string being pulled.
  const stopAutoPan = attachAutoPan(stage, () =>
    board.pointerInput.isDrawing() || board.selection.isMarqueeActive() || board.pins.isLinking());
  const stopMiddlePan = attachMiddlePan(stage);
  const presses = trackPresses(stage);

  const transformer = new Konva.Transformer({
    rotateEnabled: true,
    keepRatio: false,
    enabledAnchors: CORNER_ANCHORS,
    borderStroke: "#5f806f",
    borderStrokeWidth: 1.5,
    borderDash: [6, 4],
    anchorFill: "#ffffff",
    anchorStroke: "#3f6654",
    anchorStrokeWidth: 1.5,
    anchorSize: 10,
    anchorCornerRadius: 3,
    padding: 4,
    rotateAnchorOffset: 28,
  });
  layer.add(transformer);

  const listeners = new AbortController();
  const elements = new Map<string, BoardElement>();
  const nodes = new Map<string, Konva.Node>();

  // The parts are filled in below, in the order in which they set up their listeners.
  const board = {
    auth,
    headers: { Authorization: `Bearer ${auth.token}` },
    stage,
    stageContainer,
    layer,
    transformer,
    presses,
    signal: listeners.signal,
    elements,
    nodes,
    fontFamily: boardFont(),
    darkTheme: isDarkTheme(),
    activeTool: "select",
  } as BoardContext;

  board.history = createHistory(board);
  board.persistence = createPersistence(board);
  board.texts = createTextNodes(board);
  board.elementNodes = createElementNodes(board);
  board.arrows = createLinkedArrows(board);
  board.store = createElementStore(board);

  board.pins = createPinLayer<BoardElement>({
    stage,
    itemLayer: layer,
    editable: true,
    getElements: () => elements.values(),
    getItemNode: (id) => nodes.get(id),
    labelStyle: (element) => ({
      fontFamily: String(element.content.fontFamily || board.fontFamily),
      color: defaultColors(board.darkTheme).ink,
    }),
    onCreate: (payload) => void board.store.createElement(payload),
    onSelect: (element, event) => board.selection.click(element.id, event),
    onDragStart: (element) => board.selection.beginDrag(element.id),
    onDragMove: () => board.selection.moveDrag(),
    onDragEnd: () => board.selection.endDrag(),
    onMove: (element, change) => {
      board.store.changeElement(element, change);
      board.pins.refresh();
    },
    onContextMenu: (element, clientX, clientY) => board.menus.openObjectContextMenu(element, clientX, clientY),
  });

  board.selection = createSelection<BoardElement>({
    stage,
    itemLayer: layer,
    transformer,
    isActive: () => board.activeTool === "select",
    getElements: () => elements.values(),
    getItemNode: (id) => nodes.get(id),
    getPinNode: (id) => board.pins.getPinNode(id),
    attachmentAt: (screen) => board.pins.attachmentAt(screen),
    onChange: (ids) => {
      board.pins.setSelected(ids);
      // A lone text only changes width: its height follows the content.
      const only = ids.size === 1 ? elements.get([...ids][0]) : undefined;
      transformer.enabledAnchors(only?.type === "text" ? ["middle-left", "middle-right"] : CORNER_ANCHORS);
      // What a frame holds is found by its straight sides, so frames do not rotate.
      transformer.rotateEnabled(![...ids].some((id) => {
        const element = elements.get(id);
        return element !== undefined && isFrame(element);
      }));
      board.menus.showSelectionBar(ids);
    },
    onDrag: (done) => {
      board.arrows.refreshLinkedArrows(done);
      board.pins.refresh();
    },
    onMove: (element, change) => board.store.changeElement(element, change),
    carried: (ids) => carriedByFrames(elements.values(), ids, (element) =>
      nodes.get(element.id)?.getClientRect({ relativeTo: stage, skipShadow: true }) ?? null),
    onlyWhole: isFrame,
  });

  saved.elements.forEach((element) => elements.set(element.id, element));
  saved.elements.forEach((element) => {
    if (!isPinOrString(element)) board.elementNodes.renderElement(element);
  });
  board.pins.render();
  board.store.updateEmptyHint();

  const applyBoardTheme = (dark: boolean): void => {
    board.darkTheme = dark;
    transformer.borderStroke(dark ? "#a8c1b2" : "#5f806f");
    transformer.anchorStroke(dark ? "#a8c1b2" : "#3f6654");
    transformer.anchorFill(dark ? "#202720" : "#ffffff");
    nodes.forEach((node, elementId) => {
      const element = elements.get(elementId);
      if (!element) return;
      const zIndex = node.zIndex();
      node.destroy();
      board.elementNodes.renderElement(element).zIndex(zIndex);
    });
    orderFrames(layer);
    board.arrows.refreshLinkedArrows();
    board.pins.refresh();
    board.selection.refresh();
  };

  boardThemeCallbacks.add(applyBoardTheme);

  board.menus = createMenus(board);
  board.editing = createEditing(board);
  board.view = createView(board);
  board.pointerInput = createPointerInput(board);
  createKeyboard(board);
  createIncoming(board);
  board.clipboard = createClipboard(board);

  const resizeObserver = new ResizeObserver(() => {
    // A hidden tab has no size; keep the last one.
    if (stageContainer.clientWidth === 0 || stageContainer.clientHeight === 0) return;
    stage.width(stageContainer.clientWidth);
    stage.height(stageContainer.clientHeight);
  });
  resizeObserver.observe(stageContainer);

  layer.draw();
  // A case opens with everything on its board in sight.
  if (stage.width() > 0 && stage.height() > 0) board.view.fitAll();

  return () => {
    listeners.abort();
    stopAutoPan();
    stopMiddlePan();
    presses.release();
    board.menus.dispose();
    resizeObserver.disconnect();
    boardThemeCallbacks.delete(applyBoardTheme);
    stage.destroy();
  };
}
