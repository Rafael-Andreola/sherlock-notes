<script setup lang="ts">
import { t } from "../services/i18n";
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { answerDialog, openDialog } from "../services/dialog";

const panel = ref<HTMLElement | null>(null);
let previousFocus: HTMLElement | null = null;

watch(openDialog, async (request, previous) => {
  if (!request) {
    previousFocus?.focus();
    return;
  }
  if (!previous) previousFocus = document.activeElement as HTMLElement | null;
  await nextTick();
  const field = panel.value?.querySelector("input");
  if (field) {
    field.select();
    return;
  }
  // On a destructive question, Enter must not be the dangerous answer.
  panel.value?.querySelector<HTMLButtonElement>(request.danger ? ".secondary-button" : "[data-confirm]")?.focus();
});

/** Keeps the board shortcuts from acting behind the dialog. */
function handleKey(event: KeyboardEvent): void {
  if (!openDialog.value) return;
  event.stopPropagation();
  if (event.key === "Escape") {
    event.preventDefault();
    answerDialog(false);
    return;
  }
  // Keys are stopped here, so the field cannot listen for Enter itself.
  if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
    event.preventDefault();
    if (!event.isComposing) answerDialog(true);
    return;
  }
  if (event.key !== "Tab") return;
  event.preventDefault();
  const controls = [...(panel.value?.querySelectorAll<HTMLElement>("input, button") ?? [])];
  const current = controls.indexOf(document.activeElement as HTMLElement);
  controls[(current + (event.shiftKey ? controls.length - 1 : 1)) % controls.length]?.focus();
}

onMounted(() => window.addEventListener("keydown", handleKey, true));
onBeforeUnmount(() => window.removeEventListener("keydown", handleKey, true));
</script>

<template>
  <div v-if="openDialog" class="confirm-backdrop app-dialog" role="presentation" @click.self="answerDialog(false)">
    <div ref="panel" class="confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="app-dialog-title" aria-describedby="app-dialog-message">
      <h3 id="app-dialog-title">{{ openDialog.title }}</h3>
      <p id="app-dialog-message">{{ openDialog.message }}</p>
      <input
        v-if="openDialog.field"
        :key="openDialog.title + openDialog.field.value"
        :value="openDialog.field.value"
        :maxlength="openDialog.field.maxLength"
        aria-labelledby="app-dialog-message"
        @input="openDialog.field.value = ($event.target as HTMLInputElement).value"
      />
      <div class="confirm-actions">
        <button v-if="!openDialog.notice" type="button" class="secondary-button" @click="answerDialog(false)">{{ t('common.cancel') }}</button>
        <button type="button" data-confirm :class="openDialog.danger ? 'confirm-danger-button' : 'confirm-primary-button'" @click="answerDialog(true)">{{ openDialog.confirmLabel }}</button>
      </div>
    </div>
  </div>
</template>
