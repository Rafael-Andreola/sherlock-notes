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

/** Moves the board while an item is dragged to its edge, so it can be taken further. Returns a release function. */
export function attachAutoPan(stage: Konva.Stage): () => void {
  let pointer = { clientX: 0, clientY: 0 };
  let frame = 0;
  const listeners = new AbortController();

  window.addEventListener("mousemove", ({ clientX, clientY }) => {
    pointer = { clientX, clientY };
  }, { capture: true, signal: listeners.signal });

  function step(): void {
    frame = 0;
    if (!Konva.isDragging()) return;
    const area = stage.container().getBoundingClientRect();
    const x = push(pointer.clientX, area.left, area.right);
    const y = push(pointer.clientY, area.top, area.bottom);
    if (x || y) {
      // Konva ignores a mouse that stands still, so what is carried is kept under it from here.
      const carried = stage.find((node: Konva.Node) => node.isDragging()
        && !(node instanceof Konva.Transformer) && !(node.getParent() instanceof Konva.Transformer));
      const places = carried.map((node) => node.getAbsolutePosition());
      stage.position({ x: stage.x() - x, y: stage.y() - y });
      carried.forEach((node, index) => node.setAbsolutePosition(places[index]));
      carried.forEach((node) => node.fire("dragmove", { target: node }, true));
      stage.batchDraw();
    }
    frame = requestAnimationFrame(step);
  }

  stage.on("dragstart", (event) => {
    // Dragging the board itself or a resize handle is not carrying an item.
    if (event.target === stage || Konva.isTransforming() || frame || !("clientX" in event.evt)) return;
    pointer = { clientX: event.evt.clientX, clientY: event.evt.clientY };
    frame = requestAnimationFrame(step);
  });

  return () => {
    listeners.abort();
    cancelAnimationFrame(frame);
  };
}
