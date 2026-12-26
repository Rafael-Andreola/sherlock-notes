import { msg, t } from "../services/i18n";
import Konva from "konva";

/** One-key shortcuts of the tools, shared by the case board and the clue table. */
export const TOOLS: Record<string, { key: string; label: string }> = {
  select: { key: "S", label: msg("Selecionar") },
  text: { key: "T", label: msg("Texto") },
  image: { key: "I", label: msg("Imagem") },
  rect: { key: "C", label: msg("Caixa") },
  circle: { key: "O", label: msg("Círculo") },
  // The case board has a single shape tool; C and O pick its kind there.
  shape: { key: "C", label: msg("Forma") },
  // Only on the case board.
  frame: { key: "F", label: msg("Moldura") },
  pin: { key: "A", label: msg("Alfinete") },
  string: { key: "L", label: msg("Linha") },
  drawing: { key: "D", label: msg("Desenho livre") },
  pan: { key: "M", label: msg("Mover quadro") },
};

export function toolHint(tool: string): string {
  return `${t(TOOLS[tool].label)} (${TOOLS[tool].key})`;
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
  window.dispatchEvent(new CustomEvent("app-feedback", { detail: t("Ferramenta: {tool}", { tool: t(TOOLS[tool].label) }) }));
}
