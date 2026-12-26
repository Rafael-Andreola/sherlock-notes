import { ref } from "vue";
import { en } from "./locales/en";

/**
 * The Portuguese text is the key of each message, so the code stays readable and a missing
 * translation shows Portuguese. A new language is a new file in `locales` and a line in LANGUAGES.
 */
export const LANGUAGES = [
  { id: "pt", label: "Português", tag: "pt-BR", messages: {} as Record<string, string> },
  { id: "en", label: "English", tag: "en-US", messages: en },
] as const;

export type Language = (typeof LANGUAGES)[number]["id"];

const STORAGE_KEY = "sherlock-notes-language";

/** The saved choice; without one, the language of the computer, and English when there is no match. */
function initialLanguage(): Language {
  const saved = localStorage.getItem(STORAGE_KEY);
  const known = LANGUAGES.find(({ id }) => id === saved);
  if (known) return known.id;
  return navigator.language.toLowerCase().startsWith("pt") ? "pt" : "en";
}

export const language = ref<Language>(initialLanguage());

const current = () => LANGUAGES.find(({ id }) => id === language.value) ?? LANGUAGES[0];

/** The tag to format dates with. Templates that call it follow a change of language. */
export const localeTag = (): string => current().tag;

/** The message in the chosen language, with each {name} replaced by `values.name`. */
export function t(message: string, values: Record<string, string | number | null> = {}): string {
  const text = current().messages[message] ?? message;
  return text.replace(/\{(\w+)\}/g, (mark, name: string) => String(values[name] ?? mark));
}

/** Marks a message kept in a constant, to be translated by `t` where it is shown. */
export const msg = (message: string): string => message;

/** The desktop app writes notifications of its own, so it is told the language too. */
function announce(): void {
  document.documentElement.lang = localeTag();
  void window.sherlockDesktop?.setLanguage?.(language.value);
}

export function setLanguage(next: Language): void {
  language.value = next;
  localStorage.setItem(STORAGE_KEY, next);
  announce();
}

announce();
