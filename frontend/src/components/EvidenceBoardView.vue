<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { Trash2 } from "@lucide/vue";
import ObjectContextToolbar from "./ObjectContextToolbar.vue";
import PinColorBar from "./PinColorBar.vue";
import DrawingToolBar from "./DrawingToolBar.vue";
import { withDependents } from "../board/pins";
import { adoptStoredImage } from "../board/nodes";
import type { PlacedImage } from "../board/file-drop";
import { TOOLS, announceTool, toolForKey, toolHint } from "../board/shortcuts";
import { TOOL_ICONS } from "../board/tool-icons";
import { createEvidenceStage, type EvidenceStageController } from "../board/evidence-board";
import type { AuthData, BoardElement, Evidence, EvidenceElement, ObjectAction } from "../models/domain";
import { apiRequest } from "../services/api";
import { isSolo } from "../services/desktop";

const props = defineProps<{
  auth: AuthData;
  evidences: Evidence[];
  active: boolean;
  dark: boolean;
}>();

const emit = defineEmits<{
  evidenceUpdated: [evidence: Evidence];
  evidenceDeleted: [evidenceId: string];
  feedback: [message: string];
}>();

const isMaster = computed(() => props.auth.player.role === "master");
const headers = computed(() => ({ Authorization: `Bearer ${props.auth.token}` }));

const stageContainerRef = ref<HTMLDivElement | null>(null);
const canvasWrapRef = ref<HTMLDivElement | null>(null);
const imageInputRef = ref<HTMLInputElement | null>(null);

const selectedEvidenceId = ref<string | null>(null);
const pendingDeleteEvidence = ref<Evidence | null>(null);
const listOpen = ref(typeof window !== "undefined" ? window.innerWidth > 760 : true);
const elements = ref<EvidenceElement[]>([]);
const editTitle = ref("");
const editDescription = ref("");

const activeTool = ref("select");
const toolMenuOpen = ref(false);
const toolMenuAsContext = ref(false);
const toolMenuStyle = ref<Record<string, string>>({});

const contextMenuElement = ref<EvidenceElement | null>(null);
const objectContextStyle = ref<Record<string, string>>({});

let controller: EvidenceStageController | null = null;

type UndoAction =
  | { kind: "create"; elementIds: string[] }
  | { kind: "delete"; elements: EvidenceElement[] }
  | { kind: "update"; befores: EvidenceElement[] };

/** Undo history of the clue on screen. */
let undoStack: UndoAction[] = [];
let openUpdates: EvidenceElement[] | null = null;
/** Last version of each element known to the server. */
const versions = new Map<string, number>();
let queue: Promise<void> = Promise.resolve();

/** Runs requests one at a time, so each one uses the version left by the previous one. */
function enqueue(task: () => Promise<void>): Promise<void> {
  queue = queue.then(task).catch(() => undefined);
  return queue;
}

function cloneElement(element: EvidenceElement): EvidenceElement {
  return { ...element, content: { ...element.content } };
}

function pushUndo(evidenceId: string, action: UndoAction): void {
  if (evidenceId !== selectedEvidenceId.value) return;
  undoStack.push(action);
  if (undoStack.length > 50) undoStack.shift();
}

/** Changes made in the same tick, such as a group move, are undone together. */
function recordUpdate(before: EvidenceElement): void {
  if (!openUpdates) {
    openUpdates = [];
    pushUndo(before.evidence_id, { kind: "update", befores: openUpdates });
    queueMicrotask(() => { openUpdates = null; });
  }
  openUpdates.push(before);
}

const selectedEvidence = computed<Evidence | null>(() => {
  return props.evidences.find((item) => item.id === selectedEvidenceId.value) ?? null;
});

function syncSelectedEvidence(): void {
  const current = props.evidences.find((item) => item.id === selectedEvidenceId.value);
  if (current) {
    editTitle.value = current.title;
    editDescription.value = current.description;
    return;
  }
  const fallback =
    props.evidences.find((item) => item.visibility_status === "revealed") ??
    (isMaster.value ? props.evidences[0] : null) ??
    null;
  selectedEvidenceId.value = fallback?.id ?? null;
  editTitle.value = fallback?.title ?? "";
  editDescription.value = fallback?.description ?? "";
}

async function loadElements(): Promise<void> {
  const evidence = selectedEvidence.value;
  if (!evidence) {
    elements.value = [];
    controller?.setElements([]);
    return;
  }
  if (!isMaster.value && evidence.visibility_status !== "revealed") {
    elements.value = [];
    controller?.setElements([]);
    return;
  }
  try {
    const loaded = await apiRequest<EvidenceElement[]>(
      `/api/evidence/${evidence.id}/elements?session_id=${props.auth.session.id}`,
      { headers: headers.value },
    );
    loaded.forEach(({ id, version }) => versions.set(id, version));
    if (evidence.id !== selectedEvidenceId.value) return; // Another clue was opened meanwhile.
    elements.value = loaded;
    controller?.setElements(loaded);
  } catch (caught) {
    emit("feedback", caught instanceof Error ? caught.message : "Não foi possível carregar os elementos");
  }
}

function selectEvidence(evidence: Evidence): void {
  selectedEvidenceId.value = evidence.id;
  editTitle.value = evidence.title;
  editDescription.value = evidence.description;
  if (window.innerWidth <= 760) listOpen.value = false;
  closeMenus();
  void enqueue(loadElements);
}

function toggleList(): void {
  listOpen.value = !listOpen.value;
  void nextTick().then(() => controller?.resize());
}

async function toggleVisibility(evidence: Evidence): Promise<void> {
  const reveal = evidence.visibility_status !== "revealed";
  try {
    const updated = await apiRequest<Evidence>(
      `/api/evidence/${evidence.id}/${reveal ? "reveal" : "hide"}?session_id=${props.auth.session.id}`,
      { method: "POST", headers: headers.value },
    );
    emit("evidenceUpdated", updated);
  } catch (caught) {
    emit("feedback", caught instanceof Error ? caught.message : "Não foi possível alterar a pista");
  }
}

function requestRemoveEvidence(evidence: Evidence): void {
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
  pendingDeleteEvidence.value = evidence;
}

function cancelRemoveEvidence(): void {
  pendingDeleteEvidence.value = null;
}

async function confirmRemoveEvidence(): Promise<void> {
  const evidence = pendingDeleteEvidence.value;
  if (!evidence) return;
  pendingDeleteEvidence.value = null;
  try {
    await apiRequest<void>(
      `/api/evidence/${evidence.id}?session_id=${props.auth.session.id}`,
      { method: "DELETE", headers: headers.value },
    );
    emit("evidenceDeleted", evidence.id);
    emit("feedback", "Pista excluída");
  } catch (caught) {
    emit("feedback", caught instanceof Error ? caught.message : "Não foi possível excluir a pista");
  }
}

async function saveEvidenceMeta(): Promise<void> {
  const evidence = selectedEvidence.value;
  const title = editTitle.value.trim();
  if (!evidence || !title) return;
  try {
    const updated = await apiRequest<Evidence>(
      `/api/evidence/${evidence.id}?session_id=${props.auth.session.id}`,
      {
        method: "PATCH",
        headers: headers.value,
        body: JSON.stringify({ title, description: editDescription.value.trim() }),
      },
    );
    emit("evidenceUpdated", updated);
    emit("feedback", "Pista atualizada");
  } catch (caught) {
    emit("feedback", caught instanceof Error ? caught.message : "Não foi possível salvar a pista");
  }
}

function closeMenus(): void {
  toolMenuOpen.value = false;
  toolMenuAsContext.value = false;
  toolMenuStyle.value = {};
  contextMenuElement.value = null;
}

function toggleToolMenu(): void {
  const willOpen = !toolMenuOpen.value;
  contextMenuElement.value = null;
  toolMenuAsContext.value = false;
  toolMenuStyle.value = {};
  toolMenuOpen.value = willOpen;
}

function openToolContextMenu(clientX: number, clientY: number): void {
  contextMenuElement.value = null;
  const menuWidth = 232;
  const menuHeight = 9 * 44 + 12;
  const left = Math.max(8, Math.min(clientX, window.innerWidth - menuWidth - 8));
  const top = Math.max(8, Math.min(clientY - menuHeight / 2, window.innerHeight - menuHeight - 8));
  toolMenuAsContext.value = true;
  toolMenuStyle.value = { left: `${left}px`, top: `${top}px`, bottom: "auto" };
  toolMenuOpen.value = true;
}

function openObjectContextMenu(element: EvidenceElement, clientX: number, clientY: number): void {
  toolMenuOpen.value = false;
  toolMenuAsContext.value = false;
  const wrap = canvasWrapRef.value;
  const rect = wrap?.getBoundingClientRect();
  const parentWidth = wrap?.clientWidth ?? window.innerWidth;
  const parentHeight = wrap?.clientHeight ?? window.innerHeight;
  const menuWidth = 260;
  const menuHeight = 46;
  const left = Math.max(8, Math.min(clientX - (rect?.left ?? 0), parentWidth - menuWidth - 8));
  const top = Math.max(8, Math.min(clientY - (rect?.top ?? 0) - menuHeight - 8, parentHeight - menuHeight - 8));
  objectContextStyle.value = { left: `${left}px`, top: `${top}px` };
  contextMenuElement.value = element;
}

function selectTool(tool: string): void {
  closeMenus();
  if (tool === "image") {
    imageInputRef.value?.click();
    return;
  }
  activeTool.value = tool;
  controller?.setTool(tool);
}

function insertImageSource(src: string, name: string): void {
  if (!selectedEvidence.value || !isMaster.value) return;
  const img = new window.Image();
  img.onload = () => {
    const maxSide = 320;
    const w = img.naturalWidth || img.width || 180;
    const h = img.naturalHeight || img.height || 120;
    const scale = Math.min(1, maxSide / Math.max(w, h));
    const width = Math.max(40, Math.round(w * scale));
    const height = Math.max(40, Math.round(h * scale));
    void createElement({ type: "image", x: 32, y: 32, width, height, content: { src, name } });
  };
  img.src = src;
}

function insertImageFile(file: File): void {
  if (!selectedEvidence.value || !isMaster.value) return;

  const reader = new FileReader();
  reader.onload = () => {
    const src = typeof reader.result === "string" ? reader.result : "";
    if (src) insertImageSource(src, file.name);
  };
  reader.readAsDataURL(file);
}

function onImageSelected(): void {
  const input = imageInputRef.value;
  const file = input?.files?.[0];
  if (input) input.value = "";
  if (file) insertImageFile(file);
}

const handlePaste = (event: ClipboardEvent): void => {
  if (!props.active || !isMaster.value || !selectedEvidence.value) return;
  const target = event.target;
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || (target instanceof HTMLElement && target.isContentEditable)) {
    return;
  }

  const fileFromFiles = Array.from(event.clipboardData?.files ?? []).find((f) => f.type.startsWith("image/"));
  const item = Array.from(event.clipboardData?.items ?? []).find((clipboardItem) => clipboardItem.type.startsWith("image/"));
  const file = fileFromFiles ?? item?.getAsFile();
  if (file) {
    event.preventDefault();
    insertImageFile(file);
    return;
  }

  if (window.sherlockDesktop?.readClipboardImage) {
    event.preventDefault();
    void window.sherlockDesktop.readClipboardImage().then((payload) => {
      if (payload?.src) insertImageSource(payload.src, payload.name);
    });
  }
};

function postElement(evidenceId: string, payload: Record<string, unknown>): Promise<EvidenceElement> {
  return apiRequest<EvidenceElement>(`/api/evidence/${evidenceId}/elements?session_id=${props.auth.session.id}`, {
    method: "POST",
    headers: headers.value,
    body: JSON.stringify(payload),
  });
}

function createElement(payload: {
  type: EvidenceElement["type"];
  x: number;
  y: number;
  width: number;
  height: number;
  content: Record<string, unknown>;
}): Promise<void> {
  const evidence = selectedEvidence.value;
  if (!evidence || !isMaster.value) return Promise.resolve();
  return enqueue(async () => {
    try {
      const created = await postElement(evidence.id, payload);
      pushUndo(evidence.id, { kind: "create", elementIds: [created.id] });
      await loadElements();
    } catch (caught) {
      emit("feedback", caught instanceof Error ? caught.message : "Não foi possível adicionar o elemento");
    }
  });
}

/** All the images of one drop are undone together. */
function addDroppedImages(images: PlacedImage[]): Promise<void> {
  const evidence = selectedEvidence.value;
  if (!evidence || !isMaster.value) return Promise.resolve();
  return enqueue(async () => {
    const elementIds: string[] = [];
    try {
      for (const { src, name, x, y, width, height } of images) {
        const created = await postElement(evidence.id, { type: "image", x, y, width, height, content: { src, name } });
        elementIds.push(created.id);
      }
    } catch (caught) {
      emit("feedback", caught instanceof Error ? caught.message : "Não foi possível adicionar a imagem");
    }
    if (elementIds.length > 0) pushUndo(evidence.id, { kind: "create", elementIds });
    await loadElements();
  });
}

/** Shows the change at once and saves it in order with the others. */
function updateElement(element: EvidenceElement, patch: Record<string, unknown>): Promise<void> {
  const evidence = selectedEvidence.value;
  if (!evidence || !isMaster.value) return Promise.resolve();
  recordUpdate(cloneElement(element));
  Object.assign(element, patch);
  return enqueue(async () => {
    try {
      await saveElement(evidence.id, element.id, patch);
    } catch (caught) {
      emit("feedback", caught instanceof Error ? caught.message : "Não foi possível atualizar o elemento");
      await loadElements();
    }
  });
}

async function saveElement(evidenceId: string, elementId: string, patch: Record<string, unknown>): Promise<void> {
  const updated = await apiRequest<EvidenceElement>(
    `/api/evidence/${evidenceId}/elements/${elementId}?session_id=${props.auth.session.id}`,
    {
      method: "PATCH",
      headers: headers.value,
      body: JSON.stringify({ version: versions.get(elementId), ...patch }),
    },
  );
  versions.set(elementId, updated.version);
  const element = elements.value.find((item) => item.id === elementId);
  if (element) adoptStoredImage(element, updated);
}

function removeElement(evidenceId: string, elementId: string): Promise<void> {
  return apiRequest<void>(
    `/api/evidence/${evidenceId}/elements/${elementId}?session_id=${props.auth.session.id}`,
    { method: "DELETE", headers: headers.value },
  );
}

function deleteElements(doomed: EvidenceElement[]): Promise<void> {
  const evidence = selectedEvidence.value;
  if (!evidence || !isMaster.value) return Promise.resolve();
  return enqueue(async () => {
    const removed = new Map<string, EvidenceElement>();
    try {
      for (const { id } of doomed) {
        if (removed.has(id)) continue; // Already gone together with an earlier one.
        const gone = withDependents(elements.value, id).map(cloneElement);
        await removeElement(evidence.id, id);
        gone.forEach((element) => removed.set(element.id, element));
      }
    } catch (caught) {
      emit("feedback", caught instanceof Error ? caught.message : "Não foi possível remover o elemento");
    }
    if (removed.size > 0) pushUndo(evidence.id, { kind: "delete", elements: [...removed.values()] });
    if (contextMenuElement.value && removed.has(contextMenuElement.value.id)) contextMenuElement.value = null;
    await loadElements();
  });
}

function undoLastAction(): Promise<void> {
  return enqueue(async () => {
    const evidence = selectedEvidence.value;
    const action = evidence && undoStack.pop();
    if (!action) return;
    closeMenus();
    try {
      if (action.kind === "create") {
        for (const id of action.elementIds) await removeElement(evidence.id, id);
      } else if (action.kind === "delete") {
        // Same ids, so pins and strings find each other again.
        for (const { id, type, x, y, width, height, rotation, z_index, content } of action.elements) {
          await postElement(evidence.id, { id, type, x, y, width, height, rotation, z_index, content });
        }
      } else {
        for (const { id, x, y, width, height, rotation, z_index, content } of [...action.befores].reverse()) {
          await saveElement(evidence.id, id, { x, y, width, height, rotation, z_index, content });
        }
      }
    } catch (caught) {
      emit("feedback", caught instanceof Error ? caught.message : "Não foi possível desfazer");
    }
    await loadElements();
  });
}

async function copyElementToBoard(element: EvidenceElement): Promise<void> {
  const evidence = selectedEvidence.value;
  if (!evidence) return;
  try {
    const copied = await apiRequest<BoardElement>(
      `/api/evidence/${evidence.id}/elements/${element.id}/copy?session_id=${props.auth.session.id}`,
      { method: "POST", headers: headers.value },
    );
    window.dispatchEvent(new CustomEvent("evidence-taken", { detail: copied }));
    emit("feedback", "Copiado para o quadro principal");
  } catch (caught) {
    emit("feedback", caught instanceof Error ? caught.message : "Não foi possível copiar o elemento");
  }
}

function asBoardElement(element: EvidenceElement): BoardElement {
  return { ...element, board_id: element.evidence_id };
}

function handleContextProperty(property: string, value: string | number): void {
  const element = contextMenuElement.value;
  if (!element) return;
  void updateElement(element, { content: { ...element.content, [property]: value } });
  controller?.setElements(elements.value);
}

function handleContextAction(action: ObjectAction): void {
  const element = contextMenuElement.value;
  if (!element) return;
  closeMenus();
  if (action === "edit-text") {
    controller?.editTextElement(element);
  } else if (action === "edit-caption") {
    controller?.editCaption(element);
  } else if (action === "duplicate") {
    void createElement({
      type: element.type,
      x: element.x + 24,
      y: element.y + 24,
      width: element.width,
      height: element.height,
      content: { ...element.content },
    });
  } else if (action === "delete") {
    void deleteElements([element]);
  }
}

const handleGlobalKeydown = (event: KeyboardEvent): void => {
  if (pendingDeleteEvidence.value) {
    if (event.key === "Escape") {
      event.preventDefault();
      cancelRemoveEvidence();
    } else if (event.key === "Enter") {
      event.preventDefault();
      void confirmRemoveEvidence();
    }
    return;
  }
  if (event.key === "Escape") {
    // The first press only cancels what is open; the next one leaves the tool.
    const menuOpen = toolMenuOpen.value || contextMenuElement.value !== null;
    closeMenus();
    if (controller?.cancelString() || menuOpen || activeTool.value === "select") return;
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z" && props.active && isMaster.value) {
    const target = event.target;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
    event.preventDefault();
    void undoLastAction();
  }
  const tool = props.active && isMaster.value && selectedEvidence.value ? toolForKey(event) : null;
  if (tool && tool !== "frame") {
    event.preventDefault();
    selectTool(tool);
    if (tool !== "image") announceTool(tool);
  }
};

onMounted(() => {
  window.addEventListener("keydown", handleGlobalKeydown);
  window.addEventListener("paste", handlePaste);
  if (stageContainerRef.value && canvasWrapRef.value) {
    controller = createEvidenceStage(stageContainerRef.value, canvasWrapRef.value, isMaster.value, {
      onCreateElement: createElement,
      onUpdateElement: updateElement,
      onDeleteElements: deleteElements,
      onOpenToolContextMenu: openToolContextMenu,
      onOpenObjectContextMenu: openObjectContextMenu,
      onCloseMenus: closeMenus,
      onCopyElement: copyElementToBoard,
      onDropImages: (images) => void addDroppedImages(images),
      onFeedback: (message) => emit("feedback", message),
    });
  }
  syncSelectedEvidence();
  void enqueue(loadElements);
});

onUnmounted(() => {
  window.removeEventListener("keydown", handleGlobalKeydown);
  window.removeEventListener("paste", handlePaste);
  controller?.destroy();
  controller = null;
});

watch(selectedEvidenceId, () => { undoStack = []; }, { flush: "sync" });

// The canvas does not follow CSS, so it is drawn again with the new colors and font.
watch(() => props.dark, () => controller?.setElements(elements.value));

watch(
  () => props.evidences,
  () => {
    const previousId = selectedEvidenceId.value;
    syncSelectedEvidence();
    if (selectedEvidenceId.value !== previousId) {
      void enqueue(loadElements);
    }
  },
  { deep: true },
);

watch(
  () => props.active,
  async (isActive) => {
    if (!isActive) {
      closeMenus();
      return;
    }
    await nextTick();
    controller?.resize();
    void enqueue(loadElements);
  },
);
</script>

<template>
  <div
    id="evidence-stage"
    class="evidence-stage evidence-board-layout"
    :class="{ 'is-list-collapsed': !listOpen }"
    aria-label="Mesa de pistas"
  >
    <aside v-show="listOpen" id="evidence-list" class="evidence-list-panel">
      <div class="evidence-list-header">
        <strong>Pistas</strong>
        <button type="button" class="quiet-button evidence-list-close" @click="toggleList">Ocultar</button>
      </div>
      <div v-for="evidence in evidences" :key="evidence.id" class="evidence-list-row">
        <button
          type="button"
          class="evidence-list-item"
          :class="{ 'is-active': selectedEvidenceId === evidence.id }"
          @click="selectEvidence(evidence)"
        >
          <strong>{{ evidence.title }}</strong>
          <span v-if="isMaster && !isSolo">{{ evidence.visibility_status === "revealed" ? "Revelada" : "Oculta" }}</span>
        </button>
        <button
          v-if="isMaster && !isSolo"
          type="button"
          class="evidence-toggle"
          @click="toggleVisibility(evidence)"
        >{{ evidence.visibility_status === "revealed" ? "Ocultar" : "Revelar" }}</button>
        <button
          v-if="isMaster"
          type="button"
          class="evidence-delete"
          :title="`Excluir ${evidence.title}`"
          :aria-label="`Excluir ${evidence.title}`"
          @click="requestRemoveEvidence(evidence)"
        ><Trash2 :size="15" /></button>
      </div>
      <div v-if="evidences.length === 0" class="evidence-list-empty">Nenhuma pista cadastrada.</div>
    </aside>

    <div class="evidence-board-workspace">
      <div class="evidence-workspace-bar">
        <button
          type="button"
          class="quiet-button evidence-list-toggle"
          :aria-expanded="listOpen"
          aria-controls="evidence-list"
          @click="toggleList"
        >{{ listOpen ? "Ocultar lista" : `Pistas (${evidences.length})` }}</button>
        <form v-if="isMaster && selectedEvidence" class="evidence-meta-bar" @submit.prevent="saveEvidenceMeta">
          <input v-model="editTitle" type="text" maxlength="200" required placeholder="Título da pista" />
          <input v-model="editDescription" type="text" maxlength="5000" placeholder="Descrição da pista" />
          <button type="submit" class="primary-button">Salvar</button>
        </form>
      </div>

      <div ref="canvasWrapRef" class="board-canvas-wrap evidence-canvas-wrap">
        <div ref="stageContainerRef" id="evidence-inner-stage" class="board-stage evidence-inner-stage"></div>

        <template v-if="isMaster && selectedEvidence">
          <button
            id="evidence-tool-menu-button"
            type="button"
            class="board-add-button"
            aria-label="Adicionar objeto"
            title="Adicionar objeto"
            :aria-expanded="toolMenuOpen"
            aria-controls="evidence-tool-menu"
            @click="toggleToolMenu"
          ><span aria-hidden="true">+</span></button>

          <div
            id="evidence-tool-menu"
            class="tool-menu"
            :class="{ 'is-context-menu': toolMenuAsContext }"
            :style="toolMenuStyle"
            role="menu"
            :hidden="!toolMenuOpen"
          >
            <button type="button" role="menuitem" :title="toolHint('select')" :aria-keyshortcuts="TOOLS.select.key" :class="{ 'is-active': activeTool === 'select' }" @click="selectTool('select')"><span class="tool-symbol"><component :is="TOOL_ICONS.select" :size="18" aria-hidden="true" /></span><span>Selecionar</span><kbd aria-hidden="true">{{ TOOLS.select.key }}</kbd></button>
            <button type="button" role="menuitem" :title="toolHint('text')" :aria-keyshortcuts="TOOLS.text.key" :class="{ 'is-active': activeTool === 'text' }" @click="selectTool('text')"><span class="tool-symbol"><component :is="TOOL_ICONS.text" :size="18" aria-hidden="true" /></span><span>Texto</span><kbd aria-hidden="true">{{ TOOLS.text.key }}</kbd></button>
            <button type="button" role="menuitem" :title="toolHint('image')" :aria-keyshortcuts="TOOLS.image.key" @click="selectTool('image')"><span class="tool-symbol"><component :is="TOOL_ICONS.image" :size="18" aria-hidden="true" /></span><span>Imagem</span><kbd aria-hidden="true">{{ TOOLS.image.key }}</kbd></button>
            <button type="button" role="menuitem" :title="toolHint('rect')" :aria-keyshortcuts="TOOLS.rect.key" :class="{ 'is-active': activeTool === 'rect' }" @click="selectTool('rect')"><span class="tool-symbol"><component :is="TOOL_ICONS.rect" :size="18" aria-hidden="true" /></span><span>Caixa</span><kbd aria-hidden="true">{{ TOOLS.rect.key }}</kbd></button>
            <button type="button" role="menuitem" :title="toolHint('circle')" :aria-keyshortcuts="TOOLS.circle.key" :class="{ 'is-active': activeTool === 'circle' }" @click="selectTool('circle')"><span class="tool-symbol"><component :is="TOOL_ICONS.circle" :size="18" aria-hidden="true" /></span><span>Círculo</span><kbd aria-hidden="true">{{ TOOLS.circle.key }}</kbd></button>
            <button type="button" role="menuitem" :title="toolHint('pin')" :aria-keyshortcuts="TOOLS.pin.key" :class="{ 'is-active': activeTool === 'pin' }" @click="selectTool('pin')"><span class="tool-symbol"><component :is="TOOL_ICONS.pin" :size="18" aria-hidden="true" /></span><span>Alfinete</span><kbd aria-hidden="true">{{ TOOLS.pin.key }}</kbd></button>
            <button type="button" role="menuitem" :title="toolHint('string')" :aria-keyshortcuts="TOOLS.string.key" :class="{ 'is-active': activeTool === 'string' }" @click="selectTool('string')"><span class="tool-symbol"><component :is="TOOL_ICONS.string" :size="18" aria-hidden="true" /></span><span>Linha</span><kbd aria-hidden="true">{{ TOOLS.string.key }}</kbd></button>
            <button type="button" role="menuitem" :title="toolHint('drawing')" :aria-keyshortcuts="TOOLS.drawing.key" :class="{ 'is-active': activeTool === 'drawing' }" @click="selectTool('drawing')"><span class="tool-symbol"><component :is="TOOL_ICONS.drawing" :size="18" aria-hidden="true" /></span><span>Desenho livre</span><kbd aria-hidden="true">{{ TOOLS.drawing.key }}</kbd></button>
            <button type="button" role="menuitem" :title="toolHint('pan')" :aria-keyshortcuts="TOOLS.pan.key" :class="{ 'is-active': activeTool === 'pan' }" @click="selectTool('pan')"><span class="tool-symbol"><component :is="TOOL_ICONS.pan" :size="18" aria-hidden="true" /></span><span>Mover quadro</span><kbd aria-hidden="true">{{ TOOLS.pan.key }}</kbd></button>
          </div>

          <PinColorBar :tool="activeTool" />
          <DrawingToolBar :tool="activeTool" :dark="dark" />

          <div
            v-if="contextMenuElement"
            class="object-context-menu"
            :style="objectContextStyle"
            role="menu"
          >
            <ObjectContextToolbar
              :element="asBoardElement(contextMenuElement)"
              :dark="dark"
              @property="handleContextProperty"
              @action="handleContextAction"
            />
          </div>

          <input ref="imageInputRef" type="file" accept="image/*" hidden @change="onImageSelected" />
        </template>
      </div>
    </div>

    <div v-if="pendingDeleteEvidence" class="confirm-backdrop" role="presentation" @click.self="cancelRemoveEvidence">
      <div class="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="confirm-delete-title">
        <h3 id="confirm-delete-title">Excluir pista</h3>
        <p>Deseja excluir a pista <strong>"{{ pendingDeleteEvidence.title }}"</strong>?</p>
        <div class="confirm-actions">
          <button type="button" class="secondary-button" @click="cancelRemoveEvidence">Cancelar</button>
          <button type="button" class="confirm-danger-button" @click="confirmRemoveEvidence">Excluir</button>
        </div>
      </div>
    </div>
  </div>
</template>
