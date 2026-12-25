import { reactive } from "vue";

export const FONT_OPTIONS = [
  { id: "architects", label: "Architects Daughter", family: "Architects Daughter, cursive" },
  { id: "courier", label: "Courier Prime", family: "Courier Prime, Courier New, monospace" },
  { id: "special-elite", label: "Special Elite", family: "Special Elite, Courier New, monospace" },
  { id: "typewriter", label: "Máquina de escrever", family: "Courier New, monospace" },
] as const;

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
