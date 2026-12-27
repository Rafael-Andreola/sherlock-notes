<script setup lang="ts">
import { localeTag, t } from "../services/i18n";
import { computed, onMounted, onUnmounted, ref } from "vue";
import { ArrowLeft, Check, CheckSquare, Folder, FolderPlus, ImagePlus, LocateFixed, Trash2 } from "@lucide/vue";
import type { AuthData, CaseImage } from "../models/domain";
import { apiRequest } from "../services/api";
import { confirmDialog, promptDialog } from "../services/dialog";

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
/** The folder being filled by picking images; empty when not picking. */
const picking = ref("");
/** Picking images of the current view, to move them together. */
const selecting = ref(false);
const picked = ref(new Set<string>());
const choosing = computed(() => selecting.value || Boolean(picking.value));
/** While picking, only the images that can still go into that folder are listed. */
const shown = computed(() =>
  images.value.filter((image) => {
    if (picking.value) return Boolean(image.element_id) && image.folder !== picking.value;
    return image.folder === folder.value && (!selecting.value || Boolean(image.element_id));
  }),
);
const canCreate = computed(() => images.value.some((image) => image.element_id));

/** The board has no name in the answer; any other place is a title someone wrote. */
const placeName = (place: string): string => place || t("session.board");

function closeOnEscape(event: KeyboardEvent): void {
  if (event.key !== "Escape") return;
  if (opened.value) opened.value = null;
  else stopPicking();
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

const askFolderName = (): Promise<string | null> =>
  promptDialog({ title: t("images.newFolder"), message: t("images.folderName"), confirmLabel: t("images.continue"), value: "", maxLength: 60 });

function startPicking(name: string): void {
  picking.value = name;
  picked.value = new Set();
}

function startSelecting(): void {
  selecting.value = true;
  picked.value = new Set();
}

function stopPicking(): void {
  picking.value = "";
  selecting.value = false;
  picked.value = new Set();
}

/** A folder only exists through its images, so the name is followed by choosing them. */
async function createFolder(): Promise<void> {
  const name = await askFolderName();
  if (name) startPicking(name);
}

function togglePicked(image: CaseImage): void {
  if (!picked.value.delete(image.src)) picked.value.add(image.src);
}

function finishPicking(): void {
  const name = picking.value;
  pickedImages().forEach((image) => move(image, name));
  folder.value = name;
  stopPicking();
}

const pickedImages = (): CaseImage[] => shown.value.filter((image) => picked.value.has(image.src));

/** The value is "new", "out" or "folder:<name>", so no folder name can be taken for an action. */
async function movePicked(event: Event): Promise<void> {
  const field = event.target as HTMLSelectElement;
  const choice = field.value;
  field.value = "";
  const members = pickedImages();
  const name = choice === "new" ? await askFolderName() : choice === "out" ? "" : choice.slice("folder:".length);
  if (name === null || (choice === "new" && !name)) return;
  members.forEach((image) => move(image, name));
  stopPicking();
  // A folder left without images no longer exists.
  if (!images.value.some((image) => image.folder === folder.value)) folder.value = "";
}

/** Only the folder goes away; its images stay in the case. */
async function deleteFolder(): Promise<void> {
  const name = folder.value;
  const confirmed = await confirmDialog({
    title: t("images.deleteFolder"),
    message: t("images.deleteFolderConfirm", { folder: name }),
    confirmLabel: t("images.deleteFolder"),
    danger: true,
  });
  if (!confirmed) return;
  images.value.filter((image) => image.folder === name).forEach((image) => move(image, ""));
  folder.value = "";
}

/** An empty name undoes the folder, leaving its images at the top level. */
function renameFolder(event: Event): void {
  const name = (event.target as HTMLInputElement).value.trim();
  const members = shown.value;
  if (name === folder.value) return;
  folder.value = name;
  members.forEach((image) => move(image, name));
}

/** At the top level, one image dropped on another puts both in a new folder. */
const canStack = (target: CaseImage): boolean =>
  !folder.value && !choosing.value && Boolean(target.element_id) && dragged.value !== null && dragged.value !== target;

async function stack(target: CaseImage): Promise<void> {
  const source = dragged.value;
  if (!source || !canStack(target)) return;
  dragged.value = null;
  const name = await askFolderName();
  if (name) [target, source].forEach((image) => move(image, name));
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
    error.value = caught instanceof Error ? caught.message : t("images.loadFailed");
  }
  loading.value = false;
});

onUnmounted(() => window.removeEventListener("keydown", closeOnEscape));
</script>

<template>
  <section class="images-section" role="tabpanel">
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-else-if="loading" class="images-empty">{{ t('images.loading') }}</p>
    <p v-else-if="images.length === 0" class="images-empty">{{ t('images.empty') }}</p>
    <template v-else>
      <div v-if="picking" class="folder-heading">
        <p class="images-hint">{{ t('images.pickHint', { folder: picking }) }}</p>
        <button type="button" class="secondary-button" @click="stopPicking">{{ t('common.cancel') }}</button>
        <button type="button" class="confirm-primary-button" :disabled="picked.size === 0" @click="finishPicking"><Check :size="16" />{{ t('images.addPicked', picked.size) }}</button>
      </div>
      <div v-else-if="selecting" class="folder-heading">
        <p class="images-hint">{{ t('images.selected', picked.size) }}</p>
        <button type="button" class="secondary-button" @click="stopPicking">{{ t('common.cancel') }}</button>
        <select value="" :disabled="picked.size === 0" :aria-label="t('images.moveTo')" @change="movePicked">
          <option value="" disabled>{{ t('images.moveTo') }}</option>
          <option value="new">{{ t('images.newFolder') }}…</option>
          <template v-for="[name] in folders" :key="name">
            <option v-if="name !== folder" :value="`folder:${name}`">{{ name }}</option>
          </template>
          <option v-if="folder" value="out">{{ t('images.outOfFolder') }}</option>
        </select>
      </div>
      <div v-else-if="folder" class="folder-heading">
        <button type="button" class="secondary-button" :title="t('images.back')" @click="folder = ''" @dragover.prevent @drop.prevent="drop('')"><ArrowLeft :size="16" />{{ t('images.all') }}</button>
        <input :value="folder" maxlength="60" :aria-label="t('images.folderName')" @change="renameFolder" @keydown.enter="($event.target as HTMLInputElement).blur()" />
        <button type="button" class="secondary-button" @click="startPicking(folder)"><ImagePlus :size="16" />{{ t('images.addImages') }}</button>
        <button type="button" class="secondary-button" @click="startSelecting"><CheckSquare :size="16" />{{ t('images.select') }}</button>
        <button type="button" class="secondary-button" @click="deleteFolder"><Trash2 :size="16" />{{ t('images.deleteFolder') }}</button>
      </div>
      <div v-else-if="canCreate" class="folder-heading">
        <button type="button" class="secondary-button" @click="createFolder"><FolderPlus :size="16" />{{ t('images.newFolder') }}</button>
        <button type="button" class="secondary-button" @click="startSelecting"><CheckSquare :size="16" />{{ t('images.select') }}</button>
        <p class="images-hint">{{ t('images.folderHint') }}</p>
      </div>

      <ul class="images-grid">
        <template v-if="!folder && !choosing">
          <li v-for="[name, count] in folders" :key="`folder:${name}`">
            <button type="button" class="image-folder" @click="folder = name" @dragover.prevent @drop.prevent="drop(name)">
              <Folder :size="48" />
              <strong>{{ name }}</strong>
              <small>{{ t('images.count', count) }}</small>
            </button>
          </li>
        </template>
        <li v-for="image in shown" :key="image.src">
          <button
            type="button"
            :class="{ picked: picked.has(image.src) }"
            :title="choosing ? undefined : image.name || t('images.enlarge')"
            :aria-pressed="choosing ? picked.has(image.src) : undefined"
            :draggable="!choosing && Boolean(image.element_id)"
            @dragstart="dragged = image"
            @dragend="dragged = null"
            @dragover="canStack(image) && $event.preventDefault()"
            @drop.prevent="stack(image)"
            @click="choosing ? togglePicked(image) : (opened = image)"
          >
            <img :src="image.src" :alt="image.name" loading="lazy" draggable="false" />
            <strong>{{ image.label || image.name || t('images.image') }}</strong>
            <small>{{ picking && image.folder ? image.folder : image.places.map(placeName).join(", ") }}</small>
          </button>
          <template v-if="image.element_id && !choosing">
            <input
              class="image-field"
              :value="image.label"
              maxlength="60"
              :placeholder="t('images.label')"
              :aria-label="t('images.labelField')"
              @change="rename(image, $event)"
              @keydown.enter="($event.target as HTMLInputElement).blur()"
            />
            <button type="button" class="image-locate" :title="t('images.show')" :aria-label="t('images.show')" @click="$emit('locate', image.element_id)"><LocateFixed :size="16" /></button>
          </template>
        </li>
      </ul>
    </template>

    <div v-if="opened" class="image-viewer" role="dialog" aria-modal="true" :aria-label="t('images.enlarged')" @click="opened = null">
      <img :src="opened.src" :alt="opened.name" />
      <button type="button" class="secondary-button">{{ t('common.close') }}</button>
    </div>
  </section>
</template>
