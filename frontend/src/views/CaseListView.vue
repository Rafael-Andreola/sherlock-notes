<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { Download, Trash2, Upload } from "@lucide/vue";
import type { AuthData, CaseSummary } from "../models/domain";
import { apiBlob, apiRequest } from "../services/api";
import { removeMyCase } from "../services/auth";
import { confirmDialog } from "../services/dialog";
import { downloadBlob, fileName } from "../services/files";

const emit = defineEmits<{ opened: [auth: AuthData] }>();

const cases = ref<CaseSummary[]>([]);
const loading = ref(true);
const busy = ref(false);
const error = ref("");
const newCaseName = ref("");
const notice = ref("");
const importInput = ref<HTMLInputElement | null>(null);
const activeCases = computed(() => cases.value.filter((item) => item.status === "active"));
const archivedCases = computed(() => cases.value.filter((item) => item.status !== "active"));
const dateFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeStyle: "short" });

function describe(item: CaseSummary): string {
  return dateFormat.format(new Date(item.last_activity_at));
}

async function run(action: () => Promise<void>, fallback: string): Promise<void> {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  notice.value = "";
  try {
    await action();
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : fallback;
  } finally {
    busy.value = false;
  }
}

async function loadCases(): Promise<void> {
  cases.value = await apiRequest<CaseSummary[]>("/api/cases");
}

function createCase(): Promise<void> {
  return run(async () => {
    const name = newCaseName.value.trim();
    if (!name) return;
    emit("opened", await apiRequest<AuthData>("/api/cases", { method: "POST", body: JSON.stringify({ name }) }));
  }, "Não foi possível criar o caso");
}

function openCase(item: CaseSummary): Promise<void> {
  return run(async () => {
    emit("opened", await apiRequest<AuthData>(`/api/cases/${item.id}/open`, { method: "POST" }));
  }, "Não foi possível abrir o caso");
}

function restoreCase(item: CaseSummary): Promise<void> {
  return run(async () => {
    await apiRequest(`/api/cases/${item.id}/restore`, { method: "POST" });
    await loadCases();
  }, "Não foi possível reabrir o caso");
}

function exportCase(item: CaseSummary): Promise<void> {
  return run(async () => {
    const day = new Date().toLocaleDateString("sv");
    downloadBlob(await apiBlob(`/api/cases/${item.id}/export`), fileName(`${item.name} - backup ${day}`, "zip"));
  }, "Não foi possível exportar o caso");
}

function importCase(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  // Cleared so that choosing the same file again still counts as a change.
  input.value = "";
  if (!file) return Promise.resolve();
  return run(async () => {
    const imported = await apiRequest<CaseSummary>("/api/cases/import", {
      method: "POST",
      headers: { "Content-Type": "application/zip" },
      body: file,
    });
    notice.value = `Caso "${imported.name}" importado.`;
    await loadCases();
  }, "Não foi possível importar o caso");
}

async function deleteCase(item: CaseSummary): Promise<void> {
  const confirmed = await confirmDialog({
    title: "Excluir caso",
    message: `Excluir o caso "${item.name}"? O quadro, os textos e as imagens dele serão apagados para sempre. Isso não pode ser desfeito.`,
    confirmLabel: "Excluir",
    danger: true,
  });
  if (!confirmed) return;
  await run(async () => {
    await apiRequest<void>(`/api/cases/${item.id}`, { method: "DELETE" });
    removeMyCase(item.id);
    await loadCases();
  }, "Não foi possível excluir o caso");
}

onMounted(async () => {
  await run(loadCases, "Não foi possível carregar os casos");
  loading.value = false;
});
</script>

<template>
  <main class="shell case-shell">
    <section class="entry-card case-home">
      <header class="form-heading">
        <p class="eyebrow">sherlock-notes</p>
        <h1>Meus casos</h1>
      </header>

      <form class="auth-form case-form" @submit.prevent="createCase">
        <input v-model="newCaseName" aria-label="Nome do novo caso" required maxlength="100" placeholder="Nome do novo caso" />
        <button type="submit" class="primary-button" :disabled="busy">Criar caso</button>
      </form>

      <div class="case-import">
        <button type="button" class="secondary-button" :disabled="busy" @click="importInput?.click()"><Upload :size="15" /> Importar caso</button>
        <input ref="importInput" type="file" accept=".zip,application/zip" hidden @change="importCase" />
      </div>

      <p v-if="notice" class="case-notice" role="status">{{ notice }}</p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <p v-if="loading" class="my-cases-empty">Carregando casos...</p>

      <template v-else>
        <div v-if="activeCases.length" class="my-cases-list">
          <div v-for="item in activeCases" :key="item.id" class="case-item">
            <button
              type="button"
              class="my-case-row"
              :disabled="busy"
              @click="openCase(item)"
            >
              <span class="case-icon" aria-hidden="true">
                <img v-if="item.icon" :src="item.icon" alt="" />
                <template v-else>{{ item.name.charAt(0).toUpperCase() }}</template>
              </span>
              <span class="case-text">
                <strong>{{ item.name }}</strong>
                <small>{{ describe(item) }}</small>
              </span>
              <b>Abrir</b>
            </button>
            <button type="button" class="case-export" :disabled="busy" title="Exportar caso (backup)" :aria-label="`Exportar o caso ${item.name}`" @click="exportCase(item)"><Download :size="16" /></button>
            <button type="button" class="case-delete" :disabled="busy" title="Excluir caso" :aria-label="`Excluir o caso ${item.name}`" @click="deleteCase(item)"><Trash2 :size="16" /></button>
          </div>
        </div>
        <p v-else-if="!error" class="my-cases-empty">Nenhum caso em aberto. Crie um para começar.</p>

        <details v-if="archivedCases.length" class="case-archive">
          <summary>Arquivados ({{ archivedCases.length }})</summary>
          <div class="my-cases-list">
            <div v-for="item in archivedCases" :key="item.id" class="case-item">
              <button
                type="button"
                class="my-case-row"
                :disabled="busy"
                @click="restoreCase(item)"
              >
                <span class="case-icon" aria-hidden="true">
                  <img v-if="item.icon" :src="item.icon" alt="" />
                  <template v-else>{{ item.name.charAt(0).toUpperCase() }}</template>
                </span>
                <span class="case-text">
                  <strong>{{ item.name }}</strong>
                  <small>{{ describe(item) }}</small>
                </span>
                <b>Reabrir</b>
              </button>
              <button type="button" class="case-export" :disabled="busy" title="Exportar caso (backup)" :aria-label="`Exportar o caso ${item.name}`" @click="exportCase(item)"><Download :size="16" /></button>
              <button type="button" class="case-delete" :disabled="busy" title="Excluir caso" :aria-label="`Excluir o caso ${item.name}`" @click="deleteCase(item)"><Trash2 :size="16" /></button>
            </div>
          </div>
        </details>
      </template>
    </section>
  </main>
</template>
