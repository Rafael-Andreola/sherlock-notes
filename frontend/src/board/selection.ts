import Konva from "konva";
import { isPin, isString, type PinnableElement } from "./pins";
import { keepsPhotoRatio, type PhotoElement } from "./photo";

type Attachment = { target_id: string | null; u: number; v: number };
export type MoveChange = { x: number; y: number; content?: Record<string, unknown> };

export interface SelectionHost<T extends PinnableElement & PhotoElement> {
  stage: Konva.Stage;
  itemLayer: Konva.Layer;
  transformer: Konva.Transformer;
  /** True while the select tool may change things. */
  isActive: () => boolean;
  getElements: () => Iterable<T>;
  getItemNode: (id: string) => Konva.Node | undefined;
  getPinNode: (id: string) => Konva.Node | undefined;
  attachmentAt: (screen: Konva.Vector2d) => Attachment;
  onChange: (ids: ReadonlySet<string>) => void;
  /** Called on every step of a group drag, and once more with `done` after the moves were reported. */
  onDrag: (done: boolean) => void;
  /** Items that move along with these, such as what a frame holds. */
  carried?: (ids: ReadonlySet<string>) => string[];
  /** Items the area selection only takes when they are fully inside it. */
  onlyWhole?: (element: T) => boolean;
  /** Called once per moved element, all in the same tick. The element still has its old values. */
  onMove: (element: T, change: MoveChange) => void;
}

export interface Selection {
  ids: () => string[];
  set: (ids: Iterable<string>) => void;
  /** Plain click selects one element; with Ctrl it adds or removes it. */
  click: (id: string | null, event: MouseEvent | TouchEvent) => void;
  /** Applies the selection again after nodes were rebuilt or removed. */
  refresh: () => void;
  isMarqueeActive: () => boolean;
  /** Group drag. Each returns false when the drag belongs to a single element. */
  beginDrag: (id: string) => boolean;
  moveDrag: () => boolean;
  endDrag: () => boolean;
}

interface DragMember<T> {
  element: T;
  node: Konva.Node;
  before: { x: number; y: number; content: Record<string, unknown> };
  /** A pin pulled off an item that stays behind. */
  detached: boolean;
}

export function createSelection<T extends PinnableElement & PhotoElement>(host: SelectionHost<T>): Selection {
  const { stage, itemLayer, transformer } = host;
  let selected = new Set<string>();
  let marquee: { start: Konva.Vector2d; pressedId: string | null; rect: Konva.Rect } | null = null;
  let drag: { leader: Konva.Node; origin: Konva.Vector2d; ids: ReadonlySet<string>; members: DragMember<T>[] } | null = null;

  const nodeOf = (id: string): Konva.Node | undefined => host.getItemNode(id) ?? host.getPinNode(id);

  function set(ids: Iterable<string>): void {
    const wanted = new Set(ids);
    const elements = [...host.getElements()].filter(({ id }) => wanted.has(id));
    selected = new Set(elements.map(({ id }) => id));
    drag = null;
    transformer.keepRatio(elements.some((element) => keepsPhotoRatio(element)));
    transformer.nodes(elements.flatMap(({ id }) => host.getItemNode(id) ?? []));
    host.onChange(selected);
    itemLayer.draw();
  }

  function toggle(id: string): void {
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    set(next);
  }

  function click(id: string | null, event: MouseEvent | TouchEvent): void {
    if (marquee || ("button" in event && event.button > 0)) return;
    if (!event.ctrlKey && !event.metaKey) set(id ? [id] : []);
    else if (id) toggle(id);
  }

  /** The element that owns a clicked shape. */
  function ownerOf(target: Konva.Node): Konva.Node | null {
    let node: Konva.Node | null = target;
    while (node && node !== stage && nodeOf(node.name()) !== node) node = node.getParent();
    return node === stage ? null : node;
  }

  function updateMarquee(event: MouseEvent): void {
    if (!marquee) return;
    stage.setPointersPositions(event);
    const position = stage.getRelativePointerPosition();
    if (!position) return;
    const { start, rect } = marquee;
    rect.setAttrs({
      x: Math.min(start.x, position.x),
      y: Math.min(start.y, position.y),
      width: Math.abs(position.x - start.x),
      height: Math.abs(position.y - start.y),
    });
    itemLayer.batchDraw();
  }

  // Runs after Konva's own mouseup, so the click it fires still sees the marquee and is ignored.
  function finishMarquee(event: MouseEvent): void {
    if (!marquee) return;
    updateMarquee(event);
    window.removeEventListener("mousemove", updateMarquee);
    window.removeEventListener("mouseup", finishMarquee);
    const { rect, pressedId } = marquee;
    const area = { x: rect.x(), y: rect.y(), width: rect.width(), height: rect.height() };
    rect.destroy();
    marquee = null;
    if (Math.max(area.width, area.height) * stage.scaleX() < 4) {
      itemLayer.batchDraw();
      if (pressedId) toggle(pressedId);
      return;
    }
    set([...host.getElements()].filter((element) => {
      const node = isString(element) ? undefined : nodeOf(element.id);
      if (!node) return false;
      const box = node.getClientRect({ relativeTo: stage, skipShadow: true });
      if (!host.onlyWhole?.(element)) return Konva.Util.haveIntersection(area, box);
      return box.x >= area.x && box.y >= area.y
        && box.x + box.width <= area.x + area.width && box.y + box.height <= area.y + area.height;
    }).map(({ id }) => id));
  }

  stage.on("mousedown", (event) => {
    if (!event.evt.shiftKey || event.evt.button !== 0 || marquee || !host.isActive()) return;
    if (event.target.findAncestor((node: Konva.Node) => node === transformer, true)) return;
    const start = stage.getRelativePointerPosition();
    if (!start) return;
    // Shift would extend a text selection on the page; keep the usual loss of focus.
    event.evt.preventDefault();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    const owner = event.target === stage ? null : ownerOf(event.target);
    owner?.stopDrag();
    const rect = new Konva.Rect({
      ...start,
      fill: "rgba(95, 128, 111, 0.15)",
      stroke: "#5f806f",
      strokeWidth: 1.5,
      strokeScaleEnabled: false,
      dash: [6, 4],
      listening: false,
    });
    itemLayer.add(rect);
    marquee = { start, pressedId: owner?.name() ?? null, rect };
    window.addEventListener("mousemove", updateMarquee);
    window.addEventListener("mouseup", finishMarquee);
  });

  function beginDrag(id: string): boolean {
    if (drag) return drag.ids.has(id); // The transformer drags the other selected items along.
    const moving = new Set(selected.has(id) ? selected : [id]);
    host.carried?.(moving).forEach((other) => moving.add(other));
    const leader = nodeOf(id);
    if (moving.size < 2 || !leader) return false;
    const members: DragMember<T>[] = [];
    for (const element of host.getElements()) {
      const node = moving.has(element.id) ? nodeOf(element.id) : undefined;
      if (!node) continue;
      const targetId = isPin(element) ? String(element.content.target_id ?? "") : "";
      const attached = Boolean(targetId && host.getItemNode(targetId));
      if (attached && moving.has(targetId)) continue; // Follows its item.
      members.push({ element, node, before: { x: node.x(), y: node.y(), content: element.content }, detached: attached });
      if (attached) element.content = { ...element.content, target_id: null };
    }
    drag = { leader, origin: leader.position(), ids: moving, members };
    return true;
  }

  function applyDrag(final: boolean): void {
    if (!drag) return;
    const { leader, origin, members } = drag;
    const transformed: Konva.Node[] = transformer.nodes();
    members.forEach(({ element, node, before }) => {
      element.x = before.x + leader.x() - origin.x;
      element.y = before.y + leader.y() - origin.y;
      // On the first step the transformer moves the other items itself, right after this.
      const leftToTransformer = !final && transformed.includes(leader) && !node.isDragging() && transformed.includes(node);
      if (node !== leader && !leftToTransformer) node.position({ x: element.x, y: element.y });
    });
  }

  function moveDrag(): boolean {
    if (!drag) return false;
    applyDrag(false);
    host.onDrag(false);
    return true;
  }

  function endDrag(): boolean {
    if (!drag) return false;
    applyDrag(true);
    const { leader, origin, members } = drag;
    const moved = leader.x() !== origin.x || leader.y() !== origin.y;
    drag = null;
    if (members.some(({ detached }) => detached)) itemLayer.draw(); // Pins look for their new item in the drawn layer.
    const changes = members.map(({ element, node, before, detached }): MoveChange => ({
      x: element.x,
      y: element.y,
      ...(detached ? { content: { ...before.content, ...host.attachmentAt(node.getAbsolutePosition()) } } : {}),
    }));
    members.forEach(({ element, before }) => Object.assign(element, before));
    if (moved) members.forEach(({ element }, index) => host.onMove(element, changes[index]));
    host.onDrag(true);
    return true;
  }

  return {
    ids: () => [...selected],
    set,
    click,
    refresh: () => set(selected),
    isMarqueeActive: () => marquee !== null,
    beginDrag,
    moveDrag,
    endDrag,
  };
}
