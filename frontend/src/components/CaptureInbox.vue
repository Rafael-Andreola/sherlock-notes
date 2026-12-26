<script setup lang="ts">
import { localeTag, t } from "../services/i18n";
import { onMounted, onUnmounted, ref } from "vue";
import { SquarePlus, Trash2, X } from "@lucide/vue";
import { confirmDialog } from "../services/dialog";
import { CAPTURE_TYPE, PLACE_EVENT, inboxBridge, type Capture } from "../services/inbox";

const emit = defineEmits<{ close: [] }>();

const inbox = inboxBridge();
const captures = ref<Capture[]>([]);
const loaded = ref(false);
/** Another program may hold the shortcut. */
const registered = ref(true);
let stop: (() => void) | undefined;

async function load(): Promise<void> {
  captures.value = (await inbox?.list()) ?? [];
  loaded.value = true;
}

function place(capture: Capture): void {
  window.dispatchEvent(new CustomEvent(PLACE_EVENT, { detail: { ...capture } }));
}

function startDrag(event: DragEvent, capture: Capture): void {
  if (!event.dataTransfer) return;
  event.dataTransfer.setData(CAPTURE_TYPE, capture.id);
  event.dataTransfer.effectAllowed = "copy";
}

async function remove(capture: Capture): Promise<void> {
  if (!(await confirmDialog({ title: t("Descartar captura"), message: t("Descartar esta captura? Não dá para desfazer."), confirmLabel: t("Descartar"), danger: true }))) return;
  await inbox?.remove(capture.id);
}

const when = (date: string): string =>
  new Date(date).toLocaleString(localeTag(), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

onMounted(async () => {
  stop = inbox?.onChange(() => void load());
  registered.value = (await inbox?.shortcutRegistered()) ?? false;
  await load();
});
onUnmounted(() => stop?.());
</script>

<template>
  <section class="capture-inbox" :aria-label="t('Caixa de entrada')" @keydown.esc.stop="emit('close')">
    <header>
      <strong>{{ t('Caixa de entrada') }}</strong>
      <button type="button" :title="t('Fechar')" :aria-label="t('Fechar caixa de entrada')" @click="emit('close')"><X :size="16" /></button>
    </header>
    <p v-if="!registered" role="alert">{{ t('O atalho Ctrl+Alt+S está em uso por outro programa. Feche-o e abra o Sherlock de novo.') }}</p>
    <p v-if="loaded && !captures.length">{{ t('Nada por aqui. Copie um texto ou um print e aperte Ctrl+Alt+S, em qualquer programa.') }}</p>
    <p v-else-if="captures.length">{{ t('Arraste para o quadro.') }}</p>
    <ul>
      <li v-for="capture in captures" :key="capture.id" draggable="true" @dragstart="startDrag($event, capture)">
        <img v-if="capture.kind === 'image'" :src="capture.src" :alt="capture.name" draggable="false" />
        <p v-else class="capture-text">{{ capture.text }}</p>
        <footer>
          <span>{{ when(capture.createdAt) }}</span>
          <button type="button" :title="t('Colocar no centro do quadro')" :aria-label="t('Colocar no quadro')" @click="place(capture)"><SquarePlus :size="15" /></button>
          <button type="button" :title="t('Descartar')" :aria-label="t('Descartar captura')" @click="remove(capture)"><Trash2 :size="15" /></button>
        </footer>
      </li>
    </ul>
  </section>
</template>
