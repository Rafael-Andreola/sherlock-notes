/** Mouse behaviour shared by the case board and the clue table. */
import Konva from "konva";

/** A press that moves further than this, in screen pixels, is a drag and not a click. */
export const CLICK_SLOP = 5;
/** A second press this soon, in the same place, belongs to a double click. */
const REPEAT_TIME = 500;
// Konva's own limits are tighter: a mouse that shook while clicking dragged the item instead, and
// an unhurried double click did not open a text.
Konva.dragDistance = CLICK_SLOP;
Konva.dblClickWindow = REPEAT_TIME;
/** What a click elsewhere only closes. */
const OPEN_OVERLAYS = '.inline-text-editor, .photo-caption-editor, [role="menu"]:not([hidden])';

/** Dragging with the middle button moves the board, whatever tool is chosen or item is under it. */
export function attachMiddlePan(stage: Konva.Stage): () => void {
  const container = stage.container();
  const area = container.parentElement ?? container;
  const listeners = new AbortController();
  let pan: { x: number; y: number; cursor: string } | null = null;

  function stop(): void {
    if (!pan) return;
    container.style.cursor = pan.cursor;
    pan = null;
  }

  // Captured above the canvas, so the press never reaches the items or the tools.
  area.addEventListener("pointerdown", (event) => {
    if (event.button !== 1) return;
    event.preventDefault();
    event.stopPropagation();
    // A text being typed is saved, since it would not move along with the board.
    if (document.activeElement instanceof HTMLTextAreaElement) document.activeElement.blur();
    pan = { x: event.clientX - stage.x(), y: event.clientY - stage.y(), cursor: container.style.cursor };
    container.style.cursor = "grabbing";
  }, { capture: true, signal: listeners.signal });
  // Keeps the browser's own middle button scrolling away.
  area.addEventListener("mousedown", (event) => {
    if (event.button === 1) event.preventDefault();
  }, { capture: true, signal: listeners.signal });

  window.addEventListener("pointermove", (event) => {
    if (!pan) return;
    if (!(event.buttons & 4)) {
      stop();
      return;
    }
    stage.position({ x: event.clientX - pan.x, y: event.clientY - pan.y });
    stage.batchDraw();
  }, { signal: listeners.signal });
  window.addEventListener("pointerup", (event) => {
    if (event.button === 1) stop();
  }, { signal: listeners.signal });
  window.addEventListener("pointercancel", stop, { signal: listeners.signal });

  return () => listeners.abort();
}

export interface PressTracker {
  /** True when the last press on the board only closed an editor or a menu. */
  dismissed: () => boolean;
  /** True when the last two presses were still clicks in the same place. */
  isDoubleClick: () => boolean;
  /** Drops the second press of a double click, so the first one does not act twice. */
  ignoreRepeat: () => void;
  release: () => void;
}

export function trackPresses(stage: Konva.Stage): PressTracker {
  interface Press { x: number; y: number; time: number; dismissed: boolean; moved: boolean }
  const container = stage.container();
  const listeners = new AbortController();
  let last: Press | null = null;
  let previous: Press | null = null;
  let guard: { x: number; y: number; until: number } | null = null;

  const near = (a: { x: number; y: number }, b: { x: number; y: number }): boolean => Math.hypot(a.x - b.x, a.y - b.y) <= CLICK_SLOP;

  // On the window, to see what is open before the editors and menus close themselves.
  window.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || !(event.target instanceof Node) || !container.contains(event.target)) return;
    const press = { x: event.clientX, y: event.clientY, time: event.timeStamp, dismissed: false, moved: false };
    if (guard && press.time < guard.until && near(press, guard)) {
      guard = null;
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    guard = null;
    press.dismissed = document.querySelector(OPEN_OVERLAYS) !== null;
    previous = last;
    last = press;
  }, { capture: true, signal: listeners.signal });
  window.addEventListener("pointerup", (event) => {
    if (last && event.button === 0 && !near(last, { x: event.clientX, y: event.clientY })) last.moved = true;
  }, { capture: true, signal: listeners.signal });

  return {
    dismissed: () => last?.dismissed ?? false,
    isDoubleClick: () => Boolean(last && previous && near(last, previous) && last.time - previous.time <= REPEAT_TIME
      && [last, previous].every((press) => !press.dismissed && !press.moved)),
    ignoreRepeat: () => {
      if (last) guard = { x: last.x, y: last.y, until: performance.now() + REPEAT_TIME };
    },
    release: () => listeners.abort(),
  };
}
