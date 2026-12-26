import Konva from "konva";

/** How close to the edge of the board the pointer starts moving it, in pixels. */
const EDGE = 60;
/** Fastest movement, in pixels per frame, reached at the edge and beyond. */
const SPEED = 16;

/** Negative near the start of the range, positive near its end, zero in between. */
function push(position: number, start: number, end: number): number {
  const depth = position < start + EDGE ? position - (start + EDGE) : position > end - EDGE ? position - (end - EDGE) : 0;
  return Math.max(-1, Math.min(1, depth / EDGE)) * SPEED;
}

/**
 * Moves the board while something is taken to its edge, so it can go further: an item being dragged or
 * resized, or whatever `isDrawing` says is being drawn out from the press. Returns a release function.
 */
export function attachAutoPan(stage: Konva.Stage, isDrawing: () => boolean): () => void {
  let pointer = { clientX: 0, clientY: 0 };
  /** Where the left button went down on the board, while it is held. */
  let press: { clientX: number; clientY: number; pointerId: number } | null = null;
  let frame = 0;
  const listeners = new AbortController();
  const options = { capture: true, signal: listeners.signal };

  /** What is drawn out only moves the board on the side it is heading to, not on the side it started. */
  const heading = (speed: number, position: number, from: number): number =>
    (speed < 0 && position >= from) || (speed > 0 && position <= from) ? 0 : speed;

  function step(): void {
    frame = 0;
    if (!press) return;
    frame = requestAnimationFrame(step);

    const resizing = Konva.isTransforming();
    const carrying = !resizing && Konva.isDragging() && !stage.isDragging();
    if (!carrying && !resizing && !isDrawing()) return;

    const area = stage.container().getBoundingClientRect();
    let x = push(pointer.clientX, area.left, area.right);
    let y = push(pointer.clientY, area.top, area.bottom);
    if (!carrying) {
      x = heading(x, pointer.clientX, press.clientX);
      y = heading(y, pointer.clientY, press.clientY);
    }
    if (!x && !y) return;

    // Konva ignores a mouse that stands still, so what is carried is kept under it from here.
    const carried = carrying
      ? stage.find((node: Konva.Node) => node.isDragging() && !(node instanceof Konva.Transformer))
      : [];
    const places = carried.map((node) => node.getAbsolutePosition());
    stage.position({ x: stage.x() - x, y: stage.y() - y });
    if (carrying) {
      carried.forEach((node, index) => node.setAbsolutePosition(places[index]));
      carried.forEach((node) => node.fire("dragmove", { target: node }, true));
    } else {
      // The board moved under a still mouse: repeating the move makes the gesture reach the new place.
      const move = { bubbles: true, clientX: pointer.clientX, clientY: pointer.clientY, buttons: 1 };
      stage.content.dispatchEvent(new PointerEvent("pointermove", { ...move, pointerId: press.pointerId }));
      stage.content.dispatchEvent(new MouseEvent("mousemove", move));
    }
    stage.batchDraw();
  }

  window.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || event.pointerType === "touch") return;
    if (!(event.target instanceof Node) || !stage.container().contains(event.target)) return;
    const { clientX, clientY, pointerId } = event;
    press = { clientX, clientY, pointerId };
    pointer = { clientX, clientY };
    if (!frame) frame = requestAnimationFrame(step);
  }, options);
  window.addEventListener("mousemove", ({ clientX, clientY }) => {
    pointer = { clientX, clientY };
  }, options);
  const release = (): void => { press = null; };
  window.addEventListener("pointerup", release, options);
  window.addEventListener("pointercancel", release, options);
  window.addEventListener("blur", release, { signal: listeners.signal });

  return () => {
    listeners.abort();
    cancelAnimationFrame(frame);
  };
}
