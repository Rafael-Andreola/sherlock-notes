import { t } from "./i18n";
import { shallowRef } from "vue";

/** A question or notice shown by AppDialog, in place of the system dialogs. */
export interface DialogRequest {
  title: string;
  message: string;
  confirmLabel: string;
  /** A notice has no cancel button. */
  notice?: boolean;
  danger?: boolean;
  /** A question answered with a short text: the field starts with `value`. */
  field?: { value: string; maxLength: number };
  resolve: (confirmed: boolean) => void;
}

export const openDialog = shallowRef<DialogRequest | null>(null);
const waiting: DialogRequest[] = [];

function show(request: Omit<DialogRequest, "resolve">): Promise<boolean> {
  return new Promise((resolve) => {
    const next = { ...request, resolve };
    if (openDialog.value) waiting.push(next);
    else openDialog.value = next;
  });
}

export function answerDialog(confirmed: boolean): void {
  openDialog.value?.resolve(confirmed);
  openDialog.value = waiting.shift() ?? null;
}

export function confirmDialog(options: Pick<DialogRequest, "title" | "message" | "confirmLabel" | "danger">): Promise<boolean> {
  return show(options);
}

/** Asks for a short text; null when the question is dismissed. */
export async function promptDialog(options: Pick<DialogRequest, "title" | "message" | "confirmLabel"> & { value: string; maxLength: number }): Promise<string | null> {
  const { value, maxLength, ...request } = options;
  const field = { value, maxLength };
  return (await show({ ...request, field })) ? field.value.trim() : null;
}

export function alertDialog(message: string): Promise<boolean> {
  return show({ title: t("common.wrong"), message, confirmLabel: t("common.gotIt"), notice: true });
}
