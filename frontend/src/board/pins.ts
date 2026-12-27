import { msg } from "../services/i18n";
import Konva from "konva";
import { reactive } from "vue";

export const PIN_COLORS = [
  { value: "#d63a2f", label: msg("colors.red") },
  { value: "#2f6fd0", label: msg("colors.blue") },
  { value: "#2f9e58", label: msg("colors.green") },
  { value: "#e8b321", label: msg("colors.yellow") },
  { value: "#8a4fc0", label: msg("colors.purple") },
  { value: "#2b2f2c", label: msg("colors.black") },
  { value: "#f4f4ef", label: msg("colors.white") },
] as const;

/** Colors used by the next pin and the next string. */
export const pinPrefs = reactive({ pin: PIN_COLORS[0].value as string, string: PIN_COLORS[0].value as string });

/**
 * Pins and strings are stored as `shape` elements, told apart by `content.shape`.
 * A pin holds `target_id` and its position inside that item (`u`, `v`); a string holds `from_id` and `to_id`.
 */
export interface PinnableElement {
  id: string;
  type: string;
  x: number;
  y: number;
  content: Record<string, unknown>;
}

export interface PinPayload {
  type: "shape";
  x: number;
  y: number;
  width: number;
  height: number;
  content: Record<string, unknown>;
}

export interface PinHost<T extends PinnableElement> {
  stage: Konva.Stage;
  /** Layer that holds the items a pin can be stuck in. */
  itemLayer: Konva.Layer;
  editable: boolean;
  getElements: () => Iterable<T>;
  /** Look of the text written on a string, which follows the theme. */
  labelStyle: (element: T) => { fontFamily: string; color: string };
  getItemNode: (id: string) => Konva.Node | undefined;
  onCreate: (payload: PinPayload) => void;
  onSelect: (element: T, event: MouseEvent | TouchEvent) => void;
  /** Group drags take over from the pin's own drag by returning true. */
  onDragStart: (element: T) => boolean;
  onDragMove: () => boolean;
  onDragEnd: () => boolean;
  onMove: (element: T, change: { x: number; y: number; content: Record<string, unknown> }) => void;
  onContextMenu: (element: T, clientX: number, clientY: number) => void;
}

export interface PinLayer {
  render: () => void;
  /** Repositions pins and strings after items move, resize or rotate. */
  refresh: () => void;
  setTool: (tool: string) => void;
  setSelected: (ids: ReadonlySet<string>) => void;
  cancelString: () => boolean;
  /** True from the pin a string starts at until it is tied or given up. */
  isLinking: () => boolean;
  getPinNode: (id: string) => Konva.Node | undefined;
  attachmentAt: (screen: Konva.Vector2d) => { target_id: string | null; u: number; v: number };
}

export function isPin(element: PinnableElement): boolean {
  return element.type === "shape" && element.content.shape === "pin";
}

export function isString(element: PinnableElement): boolean {
  return element.type === "shape" && element.content.shape === "string";
}

export function isPinOrString(element: PinnableElement): boolean {
  return isPin(element) || isString(element);
}

/** The element plus everything that goes away with it: its pins, their strings and old linked arrows. */
export function withDependents<T extends PinnableElement>(elements: Iterable<T>, id: string): T[] {
  const all = [...elements];
  const ids = new Set([id]);
  const found = all.filter((element) => element.id === id);
  let previousSize = 0;
  while (ids.size !== previousSize) {
    previousSize = ids.size;
    all.forEach((element) => {
      const { target_id, from_id, to_id } = element.content;
      if (!ids.has(element.id) && [target_id, from_id, to_id].some((link) => ids.has(link as string))) {
        ids.add(element.id);
        found.push(element);
      }
    });
  }
  return found;
}

/**
 * What the strings tie to an item through its pins, or to a pin itself: the item holding the
 * pin at the other end, or that pin when it is loose. Null when the element has no pin.
 */
export function tiedByStrings(elements: Iterable<PinnableElement>, id: string): string[] | null {
  const all = [...elements];
  const pins = new Map(all.filter(isPin).map((pin) => [pin.id, pin]));
  const own = new Set([...pins.values()].filter((pin) => pin.id === id || pin.content.target_id === id).map((pin) => pin.id));
  if (own.size === 0) return null;

  const holder = (pinId: string): string | null => {
    const pin = pins.get(pinId);
    if (!pin) return null;
    const target = pin.content.target_id;
    return typeof target === "string" && all.some((element) => element.id === target) ? target : pinId;
  };
  // Strings between two pins of the same item do not tie it to anything.
  const self = new Set([id, ...[...own].map(holder)]);
  const tied = new Set<string>();
  all.filter(isString).forEach(({ content }) => {
    const ends = [String(content.from_id), String(content.to_id)];
    ends.forEach((end, index) => {
      const other = own.has(end) ? holder(ends[1 - index]) : null;
      if (other && !self.has(other)) tied.add(other);
    });
  });
  return [...tied];
}

/** Size that scales pin positions. Text keeps its glyph size when resized, so its pins use pixels; photos do scale. */
function pinBasis(node: Konva.Node): { width: number; height: number } {
  if (node instanceof Konva.Text || (node instanceof Konva.Group && !node.getAttr("photo"))) return { width: 1, height: 1 };
  return { width: node.width() || 1, height: node.height() || 1 };
}

/** Space between a string and its text. */
const LABEL_GAP = 7;

export function createPinLayer<T extends PinnableElement>(host: PinHost<T>): PinLayer {
  const { stage, itemLayer } = host;
  const layer = new Konva.Layer();
  const strings = new Konva.Group();
  const labels = new Konva.Group();
  const pins = new Konva.Group();
  layer.add(strings, labels, pins);
  stage.add(layer);

  const pinNodes = new Map<string, { element: T; node: Konva.Group }>();
  const stringNodes = new Map<string, { element: T; node: Konva.Line; label: Konva.Text }>();
  let tool = "select";
  let selectedIds: ReadonlySet<string> = new Set();
  let pending: { id: string; preview: Konva.Line } | null = null;
  let pressedAt: Konva.Vector2d | null = null;

  function pinPosition(element: T): Konva.Vector2d {
    const target = typeof element.content.target_id === "string" ? host.getItemNode(element.content.target_id) : undefined;
    if (!target) return { x: element.x, y: element.y };
    const basis = pinBasis(target);
    return target.getTransform().point({
      x: Number(element.content.u ?? 0) * basis.width,
      y: Number(element.content.v ?? 0) * basis.height,
    });
  }

  /** Where a pin lands: stuck in the topmost item under the point, or loose on the board. */
  function attachmentAt(screen: Konva.Vector2d): { target_id: string | null; u: number; v: number } {
    let node: Konva.Node | null = itemLayer.getIntersection(screen);
    while (node && node !== itemLayer && host.getItemNode(node.name()) !== node) node = node.getParent();
    if (!node || node === itemLayer || node instanceof Konva.Arrow || node.getAttr("frame")) return { target_id: null, u: 0, v: 0 };
    const local = node.getAbsoluteTransform().copy().invert().point(screen);
    const basis = pinBasis(node);
    return { target_id: node.name(), u: local.x / basis.width, v: local.y / basis.height };
  }

  function pinAt(screen: Konva.Vector2d | null): string | null {
    const id = screen ? layer.getIntersection(screen)?.getParent()?.name() : null;
    return id && pinNodes.has(id) ? id : null;
  }

  function applyMode(): void {
    pinNodes.forEach(({ node }) => node.draggable(host.editable && (tool === "select" || tool === "pin")));
    stage.container().style.cursor = tool === "pin" || tool === "string" ? "crosshair" : "";
  }

  function applySelection(): void {
    pinNodes.forEach(({ node }, id) => {
      node.findOne<Konva.Circle>(".head")?.stroke(selectedIds.has(id) ? "#ffffff" : "rgba(0, 0, 0, 0.45)")
        .strokeWidth(selectedIds.has(id) ? 3 : 1);
    });
    stringNodes.forEach(({ node }, id) => node.strokeWidth(selectedIds.has(id) ? 5 : 2.5));
    layer.batchDraw();
  }

  function refresh(): void {
    pinNodes.forEach(({ element, node }) => {
      if (node.isDragging()) return;
      const position = pinPosition(element);
      element.x = position.x;
      element.y = position.y;
      node.position(position);
    });
    stringNodes.forEach(({ element, node, label }) => {
      const from = pinNodes.get(String(element.content.from_id))?.node;
      const to = pinNodes.get(String(element.content.to_id))?.node;
      node.visible(Boolean(from && to));
      if (from && to) node.points([from.x(), from.y(), to.x(), to.y()]);
      label.visible(Boolean(from && to && element.content.label));
      if (from && to) placeLabel(element, label, from.position(), to.position());
    });
    layer.batchDraw();
  }

  /** Centered on the string and turned with it, never upside down. */
  function placeLabel(element: T, label: Konva.Text, from: Konva.Vector2d, to: Konva.Vector2d): void {
    let angle = Math.atan2(to.y - from.y, to.x - from.x) * 180 / Math.PI;
    if (angle > 90) angle -= 180;
    else if (angle <= -90) angle += 180;
    const { fontFamily, color } = host.labelStyle(element);
    label.setAttrs({ text: String(element.content.label ?? ""), fontFamily, fill: color });
    label.offset({
      x: label.width() / 2,
      y: element.content.labelBelow === true ? -LABEL_GAP : label.height() + LABEL_GAP,
    });
    label.position({ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 });
    label.rotation(angle);
  }

  function addInteractions(element: T, node: Konva.Node): void {
    node.on("click tap", (event) => {
      if (tool === "string" || ("button" in event.evt && event.evt.button > 0)) return;
      event.cancelBubble = true;
      host.onSelect(element, event.evt);
    });
    node.on("contextmenu", (event) => {
      event.evt.preventDefault();
      event.cancelBubble = true;
      host.onContextMenu(element, event.evt.clientX, event.evt.clientY);
    });
  }

  function createPin(element: T): Konva.Group {
    const color = String(element.content.color ?? PIN_COLORS[0].value);
    const node = new Konva.Group({ name: element.id });
    node.add(
      new Konva.Circle({
        name: "head",
        radius: 9,
        fill: color,
        shadowColor: "#000000",
        shadowOpacity: 0.45,
        shadowBlur: 5,
        shadowOffset: { x: 2, y: 4 },
        hitStrokeWidth: 10,
      }),
      new Konva.Circle({ x: -3, y: -3, radius: 2.8, fill: "rgba(255, 255, 255, 0.65)", listening: false }),
    );
    if (!host.editable) return node;

    addInteractions(element, node);
    node.on("mousedown touchstart", (event) => {
      if (tool !== "string" || ("button" in event.evt && event.evt.button > 0)) return;
      event.cancelBubble = true;
      if (pending && pending.id !== element.id) {
        connect(pending.id, element.id);
        return;
      }
      cancelString();
      const preview = new Konva.Line({
        points: [node.x(), node.y(), node.x(), node.y()],
        stroke: pinPrefs.string,
        strokeWidth: 2.5,
        dash: [8, 6],
        listening: false,
      });
      strings.add(preview);
      pending = { id: element.id, preview };
    });
    let draggedAlone = false;
    node.on("dragstart", () => {
      draggedAlone = !host.onDragStart(element);
    });
    node.on("dragmove", (event) => {
      event.cancelBubble = true;
      if (!host.onDragMove()) refresh();
    });
    node.on("dragend", (event) => {
      event.cancelBubble = true;
      // Also fires for a press that never became a drag.
      if (host.onDragEnd() || !draggedAlone) return;
      draggedAlone = false;
      host.onMove(element, {
        x: node.x(),
        y: node.y(),
        content: { ...element.content, ...attachmentAt(node.getAbsolutePosition()) },
      });
    });
    return node;
  }

  function createString(element: T): Konva.Line {
    const node = new Konva.Line({
      name: element.id,
      points: [],
      stroke: String(element.content.color ?? PIN_COLORS[0].value),
      lineCap: "round",
      hitStrokeWidth: 14,
      shadowColor: "#000000",
      shadowOpacity: 0.35,
      shadowBlur: 2,
      shadowOffset: { x: 1, y: 3 },
    });
    if (host.editable) addInteractions(element, node);
    return node;
  }

  function render(): void {
    cancelString();
    strings.destroyChildren();
    labels.destroyChildren();
    pins.destroyChildren();
    pinNodes.clear();
    stringNodes.clear();
    for (const element of host.getElements()) {
      if (isPin(element)) {
        const node = createPin(element);
        pinNodes.set(element.id, { element, node });
        pins.add(node);
      } else if (isString(element)) {
        const node = createString(element);
        const label = new Konva.Text({ name: element.id, fontSize: 16 });
        if (host.editable) addInteractions(element, label);
        stringNodes.set(element.id, { element, node, label });
        strings.add(node);
        labels.add(label);
      }
    }
    refresh();
    applyMode();
    applySelection();
  }

  function cancelString(): boolean {
    if (!pending) return false;
    pending.preview.destroy();
    pending = null;
    layer.batchDraw();
    return true;
  }

  function connect(fromId: string, toId: string): void {
    cancelString();
    const exists = [...stringNodes.values()].some(({ element: { content } }) =>
      (content.from_id === fromId && content.to_id === toId) || (content.from_id === toId && content.to_id === fromId));
    if (exists) return;
    host.onCreate({
      type: "shape",
      x: 0,
      y: 0,
      width: 0,
      height: 0,
      content: { shape: "string", from_id: fromId, to_id: toId, color: pinPrefs.string },
    });
  }

  if (host.editable) {
    stage.on("mousedown touchstart", () => {
      pressedAt = stage.getPointerPosition();
      // Presses on a pin do not reach the stage, so this one abandons the string.
      cancelString();
    });

    stage.on("mousemove touchmove", () => {
      const position = stage.getRelativePointerPosition();
      const from = pending && pinNodes.get(pending.id)?.node;
      if (!pending || !from || !position) return;
      pending.preview.points([from.x(), from.y(), position.x, position.y]);
      layer.batchDraw();
    });

    // Works by dragging from pin to pin or by clicking one and then the other.
    stage.on("mouseup touchend", () => {
      if (!pending) return;
      const id = pinAt(stage.getPointerPosition());
      if (id === pending.id) return;
      if (id) connect(pending.id, id);
      else cancelString();
    });

    stage.on("click tap", (event) => {
      if (tool !== "pin" || ("button" in event.evt && event.evt.button > 0)) return;
      const screen = stage.getPointerPosition();
      const position = stage.getRelativePointerPosition();
      if (!screen || !position || !pressedAt) return;
      if (Math.hypot(screen.x - pressedAt.x, screen.y - pressedAt.y) > 5) return;
      host.onCreate({
        type: "shape",
        x: position.x,
        y: position.y,
        width: 0,
        height: 0,
        content: { shape: "pin", color: pinPrefs.pin, ...attachmentAt(screen) },
      });
    });
  }

  return {
    render,
    refresh,
    setTool: (next) => {
      tool = next;
      cancelString();
      applyMode();
    },
    setSelected: (ids) => {
      selectedIds = ids;
      applySelection();
    },
    cancelString,
    isLinking: () => pending !== null,
    getPinNode: (id) => pinNodes.get(id)?.node,
    attachmentAt,
  };
}
