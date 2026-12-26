<script setup lang="ts">
import { localeTag, t } from "../services/i18n";
import { computed, onMounted, onUnmounted, ref } from "vue";
import { ArrowLeft, Folder, LocateFixed } from "@lucide/vue";
import type { AuthData, CaseImage } from "../models/domain";
import { apiRequest } from "../services/api";

const props = defineProps<{ auth: AuthData }>();
const emit = defineEmits<{ locate: [elementId: string]; change: [src: string, change: { label?: string; folder?: string }] }>();

const images = ref<CaseImage[]>([]);
const loading = ref(true);
const error = ref("");
const opened = ref<CaseImage | null>(null);
/** The folder being looked at; empty for the top level. */
const folder = ref("");
const dragged = ref<CaseImage | null>(null);

const folders = computed(() => {
  const counts = new Map<string, number>();
  images.value.forEach((image) => {
    if (image.folder) counts.set(image.folder, (counts.get(image.folder) ?? 0) + 1);
  });
  return [...counts].sort(([a], [b]) => a.localeCompare(b, localeTag()));
});
const shown = computed(() => images.value.filter((image) => image.folder === folder.value));

/** The backend says "Quadro" for the board; any other place is a title someone wrote. */
const placeName = (place: string): string => (place === "Quadro" ? t("Quadro") : place);

function closeOnEscape(event: KeyboardEvent): void {
  if (event.key === "Escape") opened.value = null;
}

function rename(image: CaseImage, event: Event): void {
  const label = (event.target as HTMLInputElement).value.trim();
  if (label === image.label) return;
  image.label = label;
  emit("change", image.src, { label });
}

function move(image: CaseImage, name: string): void {
  if (name === image.folder) return;
  image.folder = name;
  emit("change", image.src, { folder: name });
}

function moveFromField(image: CaseImage, event: Event): void {
  move(image, (event.target as HTMLInputElement).value.trim());
}

/** An empty name undoes the folder, leaving its images at the top level. */
function renameFolder(event: Event): void {
  const name = (event.target as HTMLInputElement).value.trim();
  const members = shown.value;
  if (name === folder.value) return;
  folder.value = name;
  members.forEach((image) => move(image, name));
}

function drop(name: string): void {
  if (dragged.value) move(dragged.value, name);
  dragged.value = null;
}

onMounted(async () => {
  window.addEventListener("keydown", closeOnEscape);
  try {
    images.value = await apiRequest<CaseImage[]>(`/api/board/images?session_id=${props.auth.session.id}`, {
      headers: { Authorization: `Bearer ${props.auth.token}` },
    });
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : t("Não foi possível carregar as imagens");
  }
  loading.value = false;
});

onUnmounted(() => window.removeEventListener("keydown", closeOnEscape));
</script>

<template>
  <section class="images-section" role="tabpanel">
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-else-if="loading" class="images-empty">{{ t('Carregando imagens...') }}</p>
    <p v-else-if="images.length === 0" class="images-empty">{{ t('Nenhuma imagem ainda. Cole um print no quadro com Ctrl+V.') }}</p>
    <template v-else>
      <div v-if="folder" class="folder-heading">
        <button type="button" class="secondary-button" :title="t('Voltar (solte uma imagem aqui para tirá-la da pasta)')" @click="folder = ''" @dragover.prevent @drop.prevent="drop('')"><ArrowLeft :size="16" />{{ t('Todas') }}</button>
        <input :value="folder" maxlength="60" :aria-label="t('Nome da pasta')" @change="renameFolder" @keydown.enter="($event.target as HTMLInputElement).blur()" />
      </div>
      <p v-else class="images-hint">{{ t('Para criar uma pasta, escreva o nome dela no campo "Pasta" de uma imagem. Depois é só arrastar as outras para cima dela.') }}</p>

      <ul class="images-grid">
        <template v-if="!folder">
          <li v-for="[name, count] in folders" :key="`folder:${name}`">
            <button type="button" class="image-folder" @click="folder = name" @dragover.prevent @drop.prevent="drop(name)">
              <Folder :size="48" />
              <strong>{{ name }}</strong>
              <small>{{ count === 1 ? t('1 imagem') : t('{count} imagens', { count }) }}</small>
            </button>
          </li>
        </template>
        <li v-for="image in shown" :key="image.src">
          <button type="button" :title="image.name || t('Ampliar imagem')" :draggable="Boolean(image.element_id)" @dragstart="dragged = image" @dragend="dragged = null" @click="opened = image">
            <img :src="image.src" :alt="image.name" loading="lazy" draggable="false" />
            <strong>{{ image.label || image.name || t('Imagem') }}</strong>
            <small>{{ image.places.map(placeName).join(", ") }}</small>
          </button>
          <template v-if="image.element_id">
            <input
              class="image-field"
              :value="image.label"
              maxlength="60"
              :placeholder="t('Rótulo nos links')"
              :aria-label="t('Rótulo da imagem nos links')"
              @change="rename(image, $event)"
              @keydown.enter="($event.target as HTMLInputElement).blur()"
            />
            <input
              class="image-field"
              :value="image.folder"
              maxlength="60"
              list="image-folders"
              :placeholder="t('Pasta')"
              :aria-label="t('Pasta da imagem')"
              @change="moveFromField(image, $event)"
              @keydown.enter="($event.target as HTMLInputElement).blur()"
            />
            <button type="button" class="image-locate" :title="t('Ver no quadro')" :aria-label="t('Ver no quadro')" @click="$emit('locate', image.element_id)"><LocateFixed :size="16" /></button>
          </template>
        </li>
      </ul>
      <datalist id="image-folders">
        <option v-for="[name] in folders" :key="name" :value="name"></option>
      </datalist>
    </template>

    <div v-if="opened" class="image-viewer" role="dialog" aria-modal="true" :aria-label="t('Imagem ampliada')" @click="opened = null">
      <img :src="opened.src" :alt="opened.name" />
      <button type="button" class="secondary-button">{{ t('Fechar') }}</button>
    </div>
  </section>
</template>
