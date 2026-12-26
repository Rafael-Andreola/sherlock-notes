<script setup lang="ts">
import { msg, t } from "../services/i18n";
import { onBeforeUnmount, onMounted, ref } from "vue";
import pixQr from "../assets/pix-qr.svg";
import { PIX_CODE } from "../services/support";

const emit = defineEmits<{ close: [] }>();
const closeButton = ref<HTMLButtonElement | null>(null);
const copyLabel = ref(msg("support.copy"));
let previousFocus: HTMLElement | null = null;

async function copy(): Promise<void> {
  try {
    await navigator.clipboard.writeText(PIX_CODE);
    copyLabel.value = msg("support.copied");
  } catch {
    copyLabel.value = msg("support.copyFailed");
  }
}

function handleKey(event: KeyboardEvent): void {
  if (event.key === "Escape") emit("close");
}

onMounted(() => {
  previousFocus = document.activeElement as HTMLElement | null;
  closeButton.value?.focus();
  window.addEventListener("keydown", handleKey);
});
onBeforeUnmount(() => {
  window.removeEventListener("keydown", handleKey);
  previousFocus?.focus();
});
</script>

<template>
  <div class="confirm-backdrop" role="presentation" @click.self="emit('close')">
    <div class="confirm-dialog support-dialog" role="dialog" aria-modal="true" aria-labelledby="support-dialog-title">
      <h3 id="support-dialog-title">{{ t('support.title') }}</h3>
      <p>{{ t('support.message') }}</p>
      <img :src="pixQr" :alt="t('support.qr')" width="220" height="220" />
      <div class="confirm-actions">
        <button ref="closeButton" type="button" class="secondary-button" @click="emit('close')">{{ t('common.close') }}</button>
        <button type="button" class="confirm-primary-button" @click="copy">{{ t(copyLabel) }}</button>
      </div>
    </div>
  </div>
</template>
