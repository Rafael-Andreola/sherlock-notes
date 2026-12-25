import Konva from "konva";

/** One-key shortcuts of the tools, shared by the case board and the clue table. */
export const TOOLS: Record<string, { key: string; label: string }> = {
  select: { key: "S", label: "Selecionar" },
  text: { key: "T", label: "Texto" },
  image: { key: "I", label: "Imagem" },
  rect: { key: "C", label: "Caixa" },
  circle: { key: "O", label: "Círculo" },
  // The case board has a single shape tool; C and O pick its kind there.
  shape: { key: "C", label: "Forma" },
  // Only on the case board.
  frame: { key: "F", label: "Moldura" },
  pin: { key: "A", label: "Alfinete" },
  string: { key: "L", label: "Linha" },
  drawing: { key: "D", label: "Desenho livre" },
  pan: { key: "M", label: "Mover quadro" },
};

export function toolHint(tool: string): string {
  return `${TOOLS[tool].label} (${TOOLS[tool].key})`;
}

/** The tool a key press asks for (Esc goes back to selecting), or null while typing, dragging or using another shortcut. */
export function toolForKey(event: KeyboardEvent): string | null {
  if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return null;
  if (event.repeat || event.isComposing || event.defaultPrevented) return null;
  if (Konva.isDragging() || Konva.isTransforming()) return null;
  const target = event.target;
  if (target instanceof HTMLElement
    && (target.isContentEditable || target.closest("input, textarea, select, [role=dialog]"))) return null;
  if (event.key === "Escape") return "select";
  const key = event.key.toUpperCase();
  return Object.keys(TOOLS).find((tool) => TOOLS[tool].key === key) ?? null;
}

/** With the menu closed nothing else tells which tool a key chose. */
export function announceTool(tool: string): void {
  window.dispatchEvent(new CustomEvent("app-feedback", { detail: `Ferramenta: ${TOOLS[tool].label}` }));
}
