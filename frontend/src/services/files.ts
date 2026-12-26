import { t } from "./i18n";
/** A name the file system accepts, made from a title the user chose. */
export function fileName(title: string, extension: string): string {
  const safe = title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "").replace(/\.+$/, "").trim();
  return `${safe || t("app.fileName")}.${extension}`;
}

/** Saves a file made in the page. The desktop app asks where to put it. */
export function downloadBlob(blob: Blob, name: string): void {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  // Not at once: the download still has to read it.
  window.setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
