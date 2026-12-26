import { msg } from "../services/i18n";
import { reactive } from "vue";

export type LineStyle = "solid" | "dashed" | "dotted";

export const LINE_STYLES: { value: LineStyle; label: string }[] = [
  { value: "solid", label: msg("drawing.solid") },
  { value: "dashed", label: msg("drawing.dashed") },
  { value: "dotted", label: msg("drawing.dotted") },
];

/** Look of the next drawing. An empty color follows the theme. */
export const drawingPrefs = reactive({ color: "", lineStyle: "solid" as LineStyle, strokeWidth: 3 });

/** What a new drawing stores besides its points. */
export function drawingContent(): Record<string, unknown> {
  const { color, lineStyle, strokeWidth } = drawingPrefs;
  return {
    strokeWidth,
    ...(color ? { color } : {}),
    ...(lineStyle !== "solid" ? { lineStyle } : {}),
  };
}

/** The dashes grow with the thickness, so the style reads the same at any width. */
export function lineDash(style: unknown, width: number): number[] {
  if (style === "dashed") return [width * 3, width * 2.5];
  // With round caps, a dash of almost no length is a dot.
  if (style === "dotted") return [0.1, width * 2.2];
  return [];
}
