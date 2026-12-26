<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import pixQr from "../assets/pix-qr.svg";
import { PIX_CODE } from "../services/support";

const emit = defineEmits<{ close: [] }>();
const closeButton = ref<HTMLButtonElement | null>(null);
const copyLabel = ref("Copiar código Pix");
let previousFocus: HTMLElement | null = null;

async function copy(): Promise<void> {
  try {
    await navigator.clipboard.writeText(PIX_CODE);
    copyLabel.value = "Código copiado";
  } catch {
    copyLabel.value = "Não foi possível copiar";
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
      <h3 id="support-dialog-title">Apoie o Sherlock Notes</h3>
      <p>O app é gratuito. Se quiser ajudar, envie um Pix de qualquer valor: leia o QR Code no app do seu banco ou use o copia e cola.</p>
      <img :src="pixQr" alt="QR Code do Pix para apoiar o projeto" width="220" height="220" />
      <div class="confirm-actions">
        <button ref="closeButton" type="button" class="secondary-button" @click="emit('close')">Fechar</button>
        <button type="button" class="confirm-primary-button" @click="copy">{{ copyLabel }}</button>
      </div>
    </div>
  </div>
</template>
