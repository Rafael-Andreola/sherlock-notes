<script setup lang="ts">
import { alertDialog, confirmDialog } from "../services/dialog";
import { nextTick, onMounted, onUnmounted, ref } from "vue";
import { CircleHelp, Download, Frame, Hand, Inbox, Maximize, Minus, MousePointer2, Pencil, Pin, Plus, Search, Shapes, Spline, Type } from "@lucide/vue";
import type { AuthData, Evidence, Player } from "../models/domain";
import { apiRequest } from "../services/api";
import { clearAuth, removeMyCase } from "../services/auth";
import { isSolo } from "../services/desktop";
import { squareIcon } from "../services/icon";
import { initializeBoard, setBoardTheme } from "../board/board";
import EvidenceBoardView from "../components/EvidenceBoardView.vue";
import PinColorBar from "../components/PinColorBar.vue";
import TextToolBar from "../components/TextToolBar.vue";
import ShapeToolBar from "../components/ShapeToolBar.vue";
import BoardSearch from "../components/BoardSearch.vue";
import CaptureInbox from "../components/CaptureInbox.vue";
import { inboxBridge } from "../services/inbox";
import CaseImagesView from "../components/CaseImagesView.vue";
import HelpPage from "../components/HelpPage.vue";
import { TOOLS, toolHint } from "../board/shortcuts";

const props = defineProps<{ auth: AuthData }>();
const emit = defineEmits<{ loggedOut: [] }>();

const railTools = [
  { id: "select", icon: MousePointer2 },
  { id: "text", icon: Type },
  { id: "shape", icon: Shapes },
  { id: "frame", icon: Frame },
  { id: "pin", icon: Pin },
  { id: "string", icon: Spline },
  { id: "drawing", icon: Pencil },
  { id: "pan", icon: Hand },
];

const players = ref<Player[]>([]);
const evidences = ref<Evidence[]>([]);
const evidenceTitle = ref("");
const evidenceDescription = ref("");
const activeWorkspaceTab = ref<"board" | "evidence" | "images">("board");
const boardTool = ref("select");
const sessionMenuOpen = ref(false);
const helpOpen = ref(false);
const exportMenuOpen = ref(false);
const searchOpen = ref(false);
const inboxOpen = ref(false);
const captureCount = ref(0);
/** Only the desktop app captures. */
const inbox = inboxBridge();
let stopWatchingInbox: (() => void) | undefined;
/** Unknown until the app answers, so the button does not show and vanish. */
const captureEnabled = ref(false);
const boardSearch = ref<InstanceType<typeof BoardSearch> | null>(null);
// The auth object is not reactive, so the icon shown has its own state.
const caseIcon = ref(props.auth.session.icon ?? null);
const feedbackMessage = ref("");
const darkMode = ref(localStorage.getItem("sherlock-notes-theme") === "dark");
let feedbackTimer: number | null = null;
let disposeBoard: (() => void) | undefined;
let unmounted = false;

function exportBoard(format: "png" | "pdf"): void {
  exportMenuOpen.value = false;
  window.dispatchEvent(new CustomEvent("board-export", { detail: format }));
}

function trackBoardTool(event: Event): void {
  const button = (event.target as HTMLElement).closest<HTMLElement>("[data-tool]");
  if (button?.dataset.tool) boardTool.value = button.dataset.tool;
}

async function showOnBoard(elementId: string): Promise<void> {
  activeWorkspaceTab.value = "board";
  await nextTick();
  // Two frames, so the board has its size again before centering.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    window.dispatchEvent(new CustomEvent("board-go-to", { detail: elementId }));
  }));
}

/** The search looks at the board, so it opens there. */
async function openSearch(): Promise<void> {
  activeWorkspaceTab.value = "board";
  sessionMenuOpen.value = exportMenuOpen.value = false;
  inboxOpen.value = false;
  searchOpen.value = true;
  await nextTick();
  boardSearch.value?.focus();
}

function handleSearchKey(event: KeyboardEvent): void {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== "f") return;
  // A dialog or the help page on top keeps the keyboard.
  if (helpOpen.value || document.querySelector('[aria-modal="true"]')) return;
  event.preventDefault();
  void openSearch();
}

/** The captures are placed on the board, so the inbox opens there. */
function toggleInbox(): void {
  inboxOpen.value = !inboxOpen.value || activeWorkspaceTab.value !== "board";
  activeWorkspaceTab.value = "board";
  sessionMenuOpen.value = exportMenuOpen.value = searchOpen.value = false;
}

async function setCapture(enabled: boolean): Promise<void> {
  await inbox?.setEnabled(enabled);
  captureEnabled.value = enabled;
  if (!enabled) inboxOpen.value = false;
}

async function countCaptures(): Promise<void> {
  captureCount.value = (await inbox?.list())?.length ?? 0;
}

/** The board owns its elements, so it saves what the images tab changes. */
function changeImage(src: string, change: { label?: string; folder?: string }): void {
  window.dispatchEvent(new CustomEvent("board-set-image", { detail: { src, change } }));
  showFeedback(change.folder === undefined ? "Rótulo salvo" : change.folder ? `Imagem movida para ${change.folder}` : "Imagem tirada da pasta");
}

async function loadEvidences(): Promise<void> {
  try {
    evidences.value = await apiRequest<Evidence[]>(`/api/evidence?session_id=${props.auth.session.id}`, {
      headers: { Authorization: `Bearer ${props.auth.token}` },
    });
  } catch (caught) {
    showFeedback(caught instanceof Error ? caught.message : "Não foi possível carregar as pistas");
  }
}

async function createEvidence(event: Event): Promise<void> {
  event.preventDefault();
  const title = evidenceTitle.value.trim();
  if (!title) return;

  try {
    await apiRequest<Evidence>(`/api/evidence?session_id=${props.auth.session.id}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${props.auth.token}` },
      body: JSON.stringify({
        title,
        description: evidenceDescription.value.trim(),
        visibility_status: "hidden",
      }),
    });
    evidenceTitle.value = "";
    evidenceDescription.value = "";
    await loadEvidences();
  } catch (caught) {
    showFeedback(caught instanceof Error ? caught.message : "Não foi possível criar a pista");
  }
}

function handleEvidenceUpdated(updated: Evidence): void {
  evidences.value = evidences.value.map((item) => (item.id === updated.id ? updated : item));
}

function handleEvidenceDeleted(evidenceId: string): void {
  evidences.value = evidences.value.filter((item) => item.id !== evidenceId);
}

async function loadPlayers(): Promise<void> {
  if (isSolo || props.auth.player.role !== "master") return;

  try {
    players.value = await apiRequest<Player[]>(`/api/sessions/${props.auth.session.id}/players`, {
      headers: { Authorization: `Bearer ${props.auth.token}` },
    });
  } catch (caught) {
    clearAuth();
    emit("loggedOut");
  }
}

function applyTheme(dark: boolean): void {
  darkMode.value = dark;
  localStorage.setItem("sherlock-notes-theme", dark ? "dark" : "light");
  document.documentElement.classList.toggle("dark-theme", dark);
  setBoardTheme(dark);
}

function showFeedback(message: string): void {
  feedbackMessage.value = message;
  if (feedbackTimer !== null) window.clearTimeout(feedbackTimer);
  feedbackTimer = window.setTimeout(() => {
    feedbackMessage.value = "";
    feedbackTimer = null;
  }, 2400);
}

async function copyAccessCode(): Promise<void> {
  if (!props.auth.session.access_code) return;
  await navigator.clipboard.writeText(props.auth.session.access_code);
  showFeedback("Código copiado");
}

function logout(): void {
  clearAuth();
  emit("loggedOut");
}

async function renameSession(event: Event): Promise<void> {
  const form = event.currentTarget as HTMLFormElement;
  const name = new FormData(form).get("name")?.toString().trim();
  if (!name) return;

  try {
    const updated = await apiRequest<AuthData["session"]>(`/api/sessions/${props.auth.session.id}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${props.auth.token}` },
      body: JSON.stringify({ name }),
    });
    props.auth.session.name = updated.name;
    showFeedback("Nome do caso atualizado");
  } catch (caught) {
    void alertDialog(caught instanceof Error ? caught.message : "Falha ao renomear o caso");
  }
}

async function saveIcon(icon: string): Promise<void> {
  const updated = await apiRequest<AuthData["session"]>(`/api/sessions/${props.auth.session.id}`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${props.auth.token}` },
    body: JSON.stringify({ icon }),
  });
  caseIcon.value = updated.icon ?? null;
  props.auth.session.icon = updated.icon;
}

async function changeIcon(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  // Cleared so that choosing the same file again still counts as a change.
  input.value = "";
  if (!file) return;
  try {
    await saveIcon(await squareIcon(file));
    showFeedback("Ícone do caso atualizado");
  } catch (caught) {
    void alertDialog(caught instanceof Error ? caught.message : "Falha ao salvar o ícone");
  }
}

async function removeIcon(): Promise<void> {
  try {
    await saveIcon("");
  } catch (caught) {
    void alertDialog(caught instanceof Error ? caught.message : "Falha ao remover o ícone");
  }
}

async function removePlayer(playerId: string): Promise<void> {
  if (!(await confirmDialog({ title: "Remover participante", message: "Remover este participante do caso?", confirmLabel: "Remover", danger: true }))) return;

  try {
    await apiRequest<void>(`/api/sessions/${props.auth.session.id}/players/${playerId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${props.auth.token}` },
    });
    players.value = players.value.filter((player) => player.id !== playerId);
  } catch (caught) {
    void alertDialog(caught instanceof Error ? caught.message : "Falha ao remover participante");
  }
}

async function closeSession(): Promise<void> {
  const confirmed = await confirmDialog(isSolo
    ? { title: "Arquivar caso", message: "Arquivar este caso? Você pode reabri-lo pela lista de casos.", confirmLabel: "Arquivar" }
    : { title: "Encerrar caso", message: "Encerrar o caso atual?", confirmLabel: "Encerrar", danger: true });
  if (!confirmed) return;

  try {
    await apiRequest(`/api/sessions/${props.auth.session.id}/close`, {
      method: "POST",
      headers: { Authorization: `Bearer ${props.auth.token}` },
    });
    removeMyCase(props.auth.session.id);
    clearAuth();
    emit("loggedOut");
  } catch (caught) {
    void alertDialog(caught instanceof Error ? caught.message : isSolo ? "Falha ao arquivar o caso" : "Falha ao encerrar o caso");
  }
}

const handleAppFeedback = (event: Event): void => {
  const detail = (event as CustomEvent<string>).detail;
  if (detail) showFeedback(detail);
};

const handleEvidenceUpdatedEvent = (event: Event): void => {
  const updated = (event as CustomEvent<Evidence>).detail;
  if (updated) handleEvidenceUpdated(updated);
};

/** A click or Esc outside a menu closes it; its own buttons already toggle it. */
function closeMenus(event: Event): void {
  if (event instanceof KeyboardEvent) {
    if (event.key === "Escape") sessionMenuOpen.value = exportMenuOpen.value = false;
    return;
  }
  const target = event.target as Element;
  if (!target.closest('#session-menu, [aria-controls="session-menu"]')) sessionMenuOpen.value = false;
  if (!target.closest('#export-menu, [aria-controls="export-menu"]')) exportMenuOpen.value = false;
}

onMounted(async () => {
  // Captured, because the board stops some events before they reach the window.
  window.addEventListener("pointerdown", closeMenus, true);
  window.addEventListener("keydown", closeMenus, true);
  window.addEventListener("keydown", handleSearchKey);
  window.addEventListener("app-feedback", handleAppFeedback);
  window.addEventListener("evidence-updated", handleEvidenceUpdatedEvent);
  applyTheme(darkMode.value);
  stopWatchingInbox = inbox?.onChange(() => void countCaptures());
  void countCaptures();
  void inbox?.enabled().then((enabled) => { captureEnabled.value = enabled; });
  // Clues belong to the table (RPG) mode.
  await Promise.all([loadPlayers(), isSolo ? undefined : loadEvidences()]);
  const dispose = await initializeBoard(props.auth);
  if (unmounted) dispose?.();
  else disposeBoard = dispose;
});

onUnmounted(() => {
  unmounted = true;
  disposeBoard?.();
  stopWatchingInbox?.();
  window.removeEventListener("pointerdown", closeMenus, true);
  window.removeEventListener("keydown", closeMenus, true);
  window.removeEventListener("keydown", handleSearchKey);
  if (feedbackTimer !== null) window.clearTimeout(feedbackTimer);
  window.removeEventListener("app-feedback", handleAppFeedback);
  window.removeEventListener("evidence-updated", handleEvidenceUpdatedEvent);
});
</script>

<template>
  <main class="dashboard">
    <header class="topbar">
      <div class="app-mark" aria-hidden="true">
        <img v-if="caseIcon" :src="caseIcon" alt="" />
        <span v-else>{{ auth.session.name.charAt(0).toUpperCase() }}</span>
      </div>
      <div class="topbar-title">
        <button
          type="button"
          class="session-selector"
          :aria-expanded="sessionMenuOpen"
          aria-controls="session-menu"
          @click="sessionMenuOpen = !sessionMenuOpen"
        >
          <span class="eyebrow">{{ isSolo ? "Caso" : auth.player.role === "master" ? "Mestre · Caso" : "Jogador · Caso" }}</span>
          <strong id="session-name-label">{{ auth.session.name }}</strong>
          <span class="selector-chevron" aria-hidden="true">⌄</span>
        </button>
      </div>

      <div class="workspace-tabs" role="tablist" aria-label="Área do caso">
        <button
          type="button"
          role="tab"
          :class="{ active: activeWorkspaceTab === 'board' }"
          :aria-selected="activeWorkspaceTab === 'board'"
          @click="activeWorkspaceTab = 'board'"
        >Quadro</button>
        <button
          v-if="!isSolo"
          type="button"
          role="tab"
          :class="{ active: activeWorkspaceTab === 'evidence' }"
          :aria-selected="activeWorkspaceTab === 'evidence'"
          @click="activeWorkspaceTab = 'evidence'"
        >Pistas <span v-if="evidences.length">{{ evidences.length }}</span></button>
        <button
          type="button"
          role="tab"
          :class="{ active: activeWorkspaceTab === 'images' }"
          :aria-selected="activeWorkspaceTab === 'images'"
          @click="activeWorkspaceTab = 'images'"
        >Imagens</button>
      </div>

      <div class="topbar-actions">
        <button
          v-if="!isSolo && auth.session.access_code"
          id="copy-access-code"
          type="button"
          class="access-code-button"
          title="Copiar código"
          @click="copyAccessCode"
        >{{ auth.session.access_code }}</button>
        <button v-if="auth.player.role === 'master'" id="close-button" type="button" class="quiet-button" @click="closeSession">{{ isSolo ? "Arquivar" : "Encerrar" }}</button>
        <button id="logout-button" type="button" class="secondary-button" @click="logout">{{ isSolo ? "Meus casos" : "Sair" }}</button>
        <button
          v-if="captureEnabled"
          type="button"
          class="settings-button inbox-button"
          :aria-expanded="inboxOpen"
          aria-label="Caixa de entrada"
          title="Caixa de entrada (capturar: Ctrl+Alt+S)"
          @click="toggleInbox"
        ><Inbox :size="18" /><span v-if="captureCount" class="inbox-count">{{ captureCount }}</span></button>
        <button
          type="button"
          class="settings-button"
          aria-label="Buscar no caso"
          title="Buscar no caso (Ctrl+F)"
          aria-keyshortcuts="Control+F"
          @click="openSearch"
        ><Search :size="18" /></button>
        <button
          type="button"
          class="settings-button"
          aria-label="Ajuda"
          title="Ajuda"
          @click="helpOpen = true; sessionMenuOpen = false"
        ><CircleHelp :size="18" /></button>
        <button
          type="button"
          class="settings-button"
          :aria-expanded="sessionMenuOpen"
          aria-controls="session-menu"
          aria-label="Configurações do caso"
          title="Configurações do caso"
          @click="sessionMenuOpen = !sessionMenuOpen"
        >⚙</button>
      </div>

      <div v-if="sessionMenuOpen" id="session-menu" class="session-menu" role="dialog" aria-label="Configurações do caso">
        <form v-if="auth.player.role === 'master'" id="rename-session-form" class="session-name-form" @submit.prevent="renameSession">
          <label for="session-name-input">Nome do caso</label>
          <div class="session-name-row">
            <input id="session-name-input" name="name" :value="auth.session.name" maxlength="100" required />
            <button type="submit" class="primary-button">Salvar</button>
          </div>
        </form>

        <div v-if="auth.player.role === 'master'" class="icon-setting">
          <div class="case-icon" aria-hidden="true">
            <img v-if="caseIcon" :src="caseIcon" alt="" />
            <span v-else>{{ auth.session.name.charAt(0).toUpperCase() }}</span>
          </div>
          <strong>Ícone do caso</strong>
          <label class="secondary-button icon-choose">
            Escolher imagem
            <input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/bmp" @change="changeIcon" />
          </label>
          <button v-if="caseIcon" type="button" class="quiet-button" @click="removeIcon">Remover</button>
        </div>

        <div v-if="!isSolo" class="participant-heading">
          <p class="eyebrow">Participantes</p>
          <span id="participant-count">{{ players.length }}</span>
        </div>
        <div class="theme-setting">
          <div>
            <strong>Modo escuro</strong>
            <span>Alternar a aparência da interface</span>
          </div>
          <label class="theme-switch">
            <input
              type="checkbox"
              :checked="darkMode"
              aria-label="Modo escuro"
              @change="applyTheme(($event.target as HTMLInputElement).checked)"
            />
            <span aria-hidden="true"></span>
          </label>
        </div>

        <div v-if="inbox" class="theme-setting">
          <div>
            <strong>Captura e caixa de entrada</strong>
            <span>Atalho Ctrl+Alt+S, mesmo em outros programas</span>
          </div>
          <label class="theme-switch">
            <input
              type="checkbox"
              :checked="captureEnabled"
              aria-label="Captura e caixa de entrada"
              @change="setCapture(($event.target as HTMLInputElement).checked)"
            />
            <span aria-hidden="true"></span>
          </label>
        </div>

        <ul v-if="!isSolo" id="participant-list" class="participant-list">
          <li v-for="player in players" :key="player.id">
            <div>
              <strong>{{ player.display_name }}</strong>
              <span>{{ player.role === "master" ? "Mestre" : "Jogador" }}</span>
            </div>
            <button
              v-if="player.role === 'player'"
              type="button"
              class="remove-player-button"
              :aria-label="`Remover ${player.display_name}`"
              @click="removePlayer(player.id)"
            >Remover</button>
          </li>
          <li v-if="players.length === 0"><span>Nenhum participante além deste usuário.</span></li>
        </ul>
      </div>
    </header>

    <HelpPage v-if="helpOpen" @close="helpOpen = false" />

    <Transition name="feedback">
      <div v-if="feedbackMessage" class="app-feedback" role="status" aria-live="polite">
        <span aria-hidden="true">✓</span>
        <strong>{{ feedbackMessage }}</strong>
      </div>
    </Transition>

    <CaseImagesView v-if="activeWorkspaceTab === 'images'" :auth="auth" @locate="showOnBoard" @change="changeImage" />

    <section v-show="activeWorkspaceTab === 'board'" class="board-section">
      <div class="board-canvas-wrap">
        <div id="board-stage" class="board-stage" aria-label="Quadro de investigação"></div>
        <p id="board-empty" class="board-empty" hidden>
          <strong>Quadro vazio</strong>
          <span>Cole um print com Ctrl+V, arraste imagens do computador, ou escolha Texto e dê dois cliques no quadro.</span>
        </p>
        <BoardSearch v-if="searchOpen" ref="boardSearch" @close="searchOpen = false" @locate="showOnBoard" />
        <CaptureInbox v-if="inboxOpen" @close="inboxOpen = false" />
        <div class="tool-rail" role="toolbar" aria-label="Ferramentas" aria-orientation="vertical" @click="trackBoardTool">
          <button
            v-for="tool in railTools"
            :key="tool.id"
            type="button"
            :class="{ 'is-active': tool.id === 'select' }"
            :data-tool="tool.id"
            :title="tool.id === 'shape' ? 'Forma (C / O)' : toolHint(tool.id)"
            :aria-label="TOOLS[tool.id].label"
            :aria-keyshortcuts="TOOLS[tool.id].key"
          ><component :is="tool.icon" :size="18" /><kbd aria-hidden="true">{{ TOOLS[tool.id].key }}</kbd></button>
        </div>
        <div class="zoom-bar" role="group" aria-label="Zoom">
          <button type="button" id="zoom-out" title="Diminuir zoom" aria-label="Diminuir zoom"><Minus :size="16" /></button>
          <button type="button" id="zoom-level" title="Voltar para 100%">100%</button>
          <button type="button" id="zoom-in" title="Aumentar zoom" aria-label="Aumentar zoom"><Plus :size="16" /></button>
          <button type="button" id="zoom-fit" title="Enquadrar tudo" aria-label="Enquadrar tudo"><Maximize :size="16" /></button>
          <button
            type="button"
            title="Exportar quadro"
            aria-label="Exportar quadro"
            aria-controls="export-menu"
            :aria-expanded="exportMenuOpen"
            @click="exportMenuOpen = !exportMenuOpen"
          ><Download :size="16" /></button>
        </div>
        <div v-if="exportMenuOpen" id="export-menu" class="export-menu" role="menu" aria-label="Exportar quadro">
          <button type="button" role="menuitem" @click="exportBoard('png')">Salvar como imagem (PNG)</button>
          <button type="button" role="menuitem" @click="exportBoard('pdf')">Salvar como PDF</button>
        </div>
        <button
          type="button"
          id="tool-menu-button"
          class="board-add-button"
          aria-label="Adicionar objeto"
          title="Adicionar objeto"
          aria-expanded="false"
          aria-controls="tool-menu"
        ><span aria-hidden="true">+</span></button>
        <div id="tool-menu" class="tool-menu" role="menu" hidden @click="trackBoardTool">
          <button type="button" role="menuitem" :title="toolHint('select')" :aria-keyshortcuts="TOOLS.select.key" data-tool="select"><span class="tool-symbol">S</span><span>Selecionar</span><kbd aria-hidden="true">{{ TOOLS.select.key }}</kbd></button>
          <button type="button" role="menuitem" :title="toolHint('text')" :aria-keyshortcuts="TOOLS.text.key" data-tool="text"><span class="tool-symbol">T</span><span>Texto</span><kbd aria-hidden="true">{{ TOOLS.text.key }}</kbd></button>
          <button type="button" role="menuitem" title="Forma (C / O)" aria-keyshortcuts="C O" data-tool="shape"><span class="tool-symbol">▭</span><span>Forma</span><kbd aria-hidden="true">{{ TOOLS.shape.key }}</kbd></button>
          <button type="button" role="menuitem" :title="toolHint('frame')" :aria-keyshortcuts="TOOLS.frame.key" data-tool="frame"><span class="tool-symbol">▣</span><span>Moldura</span><kbd aria-hidden="true">{{ TOOLS.frame.key }}</kbd></button>
          <button type="button" role="menuitem" :title="toolHint('pin')" :aria-keyshortcuts="TOOLS.pin.key" data-tool="pin"><span class="tool-symbol">●</span><span>Alfinete</span><kbd aria-hidden="true">{{ TOOLS.pin.key }}</kbd></button>
          <button type="button" role="menuitem" :title="toolHint('string')" :aria-keyshortcuts="TOOLS.string.key" data-tool="string"><span class="tool-symbol">╱</span><span>Linha</span><kbd aria-hidden="true">{{ TOOLS.string.key }}</kbd></button>
          <button type="button" role="menuitem" :title="toolHint('drawing')" :aria-keyshortcuts="TOOLS.drawing.key" data-tool="drawing"><span class="tool-symbol">~</span><span>Desenho livre</span><kbd aria-hidden="true">{{ TOOLS.drawing.key }}</kbd></button>
          <button type="button" role="menuitem" :title="toolHint('pan')" :aria-keyshortcuts="TOOLS.pan.key" data-tool="pan"><span class="tool-symbol">✥</span><span>Mover quadro</span><kbd aria-hidden="true">{{ TOOLS.pan.key }}</kbd></button>
        </div>
        <PinColorBar :tool="boardTool" />
        <TextToolBar :tool="boardTool" :dark="darkMode" />
        <ShapeToolBar :tool="boardTool" :dark="darkMode" />
        <div id="selection-bar" class="object-context-menu selection-bar" role="toolbar" aria-label="Propriedades do objeto" hidden></div>
        <div id="object-context-menu" class="object-context-menu object-menu" role="menu" hidden></div>
      </div>
    </section>

    <section v-if="!isSolo" v-show="activeWorkspaceTab === 'evidence'" class="evidence-section" role="tabpanel">
      <form v-if="auth.player.role === 'master'" class="evidence-form evidence-form-page" @submit="createEvidence">
        <input v-model="evidenceTitle" maxlength="200" required placeholder="Título da pista" />
        <input v-model="evidenceDescription" type="text" maxlength="5000" placeholder="Descrição da pista" />
        <button type="submit" class="primary-button">Adicionar</button>
      </form>

      <EvidenceBoardView
        :auth="auth"
        :evidences="evidences"
        :active="activeWorkspaceTab === 'evidence'"
        :dark="darkMode"
        @evidence-updated="handleEvidenceUpdated"
        @evidence-deleted="handleEvidenceDeleted"
        @feedback="showFeedback"
      />
    </section>
  </main>
</template>
