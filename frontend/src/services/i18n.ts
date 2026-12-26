import { createI18n } from "vue-i18n";
import portuguese from "../locales/pt-BR.json";

/**
 * Translations are done by vue-i18n, one file per language in `locales`, named with its language tag.
 * Adding a file there is all it takes to offer a new language. What a file does not have is shown in
 * English; the keys themselves come from the Portuguese file.
 */
const files = import.meta.glob<{ languageName: string }>("../locales/*.json", { eager: true, import: "default" });
const messages: Record<string, { languageName: string }> = Object.fromEntries(
  Object.entries(files).map(([path, content]) => [path.slice(path.lastIndexOf("/") + 1, -".json".length), content]),
);

export const LANGUAGES = Object.entries(messages).map(([id, { languageName }]) => ({ id, label: languageName }));

/** Every key of the Portuguese file, such as "cases.import". */
type KeysOf<T> = { [K in keyof T & string]: T[K] extends string ? K : `${K}.${KeysOf<T[K]>}` }[keyof T & string];
export type MessageKey = KeysOf<typeof portuguese>;

const STORAGE_KEY = "sherlock-notes-language";
/** For a computer in a language that has no file, and for messages a file does not have. */
const DEFAULT_LANGUAGE = "en-US";

/** The saved choice; without one, the language of the computer. "pt-PT" reads the "pt-BR" file. */
function initialLanguage(): string {
  for (const wanted of [localStorage.getItem(STORAGE_KEY), ...navigator.languages]) {
    if (!wanted) continue;
    const ids = Object.keys(messages);
    const match = ids.find((id) => id === wanted) ?? ids.find((id) => id.split("-")[0] === wanted.split("-")[0]);
    if (match) return match;
  }
  return DEFAULT_LANGUAGE;
}

const i18n = createI18n({
  legacy: false,
  locale: initialLanguage(),
  fallbackLocale: DEFAULT_LANGUAGE,
  messages,
});

export const language = i18n.global.locale;

/** The tag to format dates with. Templates that call it follow a change of language. */
export const localeTag = (): string => language.value;

const translate = i18n.global.t as unknown as (key: string, values?: number | Record<string, unknown>) => string;

/**
 * The message in the chosen language. `values` fills each {name}; a number picks the plural form
 * ("1 image | {count} images") and fills {count}.
 */
export function t(key: MessageKey, values?: number | Record<string, unknown>): string {
  return values === undefined ? translate(key) : translate(key, values);
}

/** Marks a key kept in a constant, to be translated by `t` where it is shown. */
export const msg = (key: MessageKey): MessageKey => key;

/** The desktop app writes notifications of its own, so it is handed their texts. */
function announce(): void {
  document.documentElement.lang = language.value;
  void window.sherlockDesktop?.setNotificationTexts?.({
    nothing: t("notifications.nothing"),
    repeated: t("notifications.repeated"),
    text: t("notifications.text"),
    image: t("notifications.image"),
    failed: t("notifications.failed"),
  });
}

export function setLanguage(next: string): void {
  language.value = next;
  localStorage.setItem(STORAGE_KEY, next);
  announce();
}

announce();
