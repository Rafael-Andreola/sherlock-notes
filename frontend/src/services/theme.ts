import { ref } from "vue";
import { setBoardTheme } from "../board/board";

const STORAGE_KEY = "sherlock-notes-theme";

export const darkMode = ref(localStorage.getItem(STORAGE_KEY) === "dark");

export function applyTheme(dark: boolean): void {
  darkMode.value = dark;
  localStorage.setItem(STORAGE_KEY, dark ? "dark" : "light");
  document.documentElement.classList.toggle("dark-theme", dark);
  // The canvas does not follow CSS.
  setBoardTheme(dark);
}
