import { msg, t } from "../services/i18n";
import { reactive } from "vue";

export const FONT_OPTIONS = [
  { id: "architects", label: "Architects Daughter", family: "Architects Daughter, cursive" },
  { id: "courier", label: "Courier Prime", family: "Courier Prime, Courier New, monospace" },
  { id: "inter", label: "Inter", family: "Inter, sans-serif" },
  { id: "lora", label: "Lora", family: "Lora, Georgia, serif" },
  { id: "caveat", label: "Caveat", family: "Caveat, cursive" },
  { id: "special-elite", label: "Special Elite", family: "Special Elite, Courier New, monospace" },
  { id: "typewriter", key: msg("text.typewriter"), label: "", family: "Courier New, monospace" },
] as const;

/** Typefaces keep their names; a font described by words is translated. */
export const fontLabel = (font: (typeof FONT_OPTIONS)[number]): string => ("key" in font ? t(font.key) : font.label);

/** Look of the next text. An empty font is the default one; an empty color follows the theme. */
export const textPrefs = reactive({ fontFamily: "", fontSize: 18, color: "", bold: false, italic: false });

/** What a new text element stores: only the choices that differ from the defaults. */
export function textContent(): Record<string, unknown> {
  const { fontFamily, fontSize, color, bold, italic } = textPrefs;
  return {
    fontSize,
    ...(fontFamily ? { fontFamily } : {}),
    ...(color ? { color } : {}),
    ...(bold ? { bold } : {}),
    ...(italic ? { italic } : {}),
  };
}
