import { ref } from "vue";

const STORAGE_KEY = "sherlock-text-colors";
const LIMIT = 5;
const isColor = (value: unknown): value is string => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);

function stored(): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(list) ? list.filter(isColor).slice(0, LIMIT) : [];
  } catch {
    return [];
  }
}

/** Last colors given to texts, the newest first. */
export const recentColors = ref(stored());

export function rememberColor(color: string): void {
  if (!isColor(color)) return;
  const value = color.toLowerCase();
  recentColors.value = [value, ...recentColors.value.filter((other) => other !== value)].slice(0, LIMIT);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(recentColors.value));
}
