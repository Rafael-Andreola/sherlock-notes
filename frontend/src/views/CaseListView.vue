<script setup lang="ts">
import { localeTag, t } from "../services/i18n";
import { computed, onMounted, ref } from "vue";
import { ChevronRight, Download, Folder, Heart, MessageSquarePlus, Moon, Plus, RotateCcw, Star, Sun, Trash2, Upload } from "@lucide/vue";
import type { AuthData, CaseSummary } from "../models/domain";
import { apiBlob, apiRequest } from "../services/api";
import { confirmDialog } from "../services/dialog";
import { FEEDBACK_URL, REPO_URL } from "../services/feedback";
import { downloadBlob, fileName } from "../services/files";
import { applyTheme, darkMode } from "../services/theme";
import LanguageSelect from "../components/LanguageSelect.vue";
import ChangelogDialog from "../components/ChangelogDialog.vue";
import StarNotice from "../components/StarNotice.vue";
import SupportDialog from "../components/SupportDialog.vue";
import UpdateButton from "../components/UpdateButton.vue";
import { appVersion } from "../services/version";

const emit = defineEmits<{ opened: [auth: AuthData] }>();

const cases = ref<CaseSummary[]>([]);
const loading = ref(true);
const busy = ref(false);
const supportOpen = ref(false);
const changelogOpen = ref(false);
const error = ref("");
const newCaseName = ref("");
const notice = ref("");
const importInput = ref<HTMLInputElement | null>(null);
const activeCases = computed(() => cases.value.filter((item) => item.status === "active"));
const archivedCases = computed(() => cases.value.filter((item) => item.status !== "active"));

/** Today and yesterday by name, since those are the cases most likely being looked for. */
function describe(item: CaseSummary): string {
  const date = new Date(item.last_activity_at);
  const time = new Intl.DateTimeFormat(localeTag(), { timeStyle: "short" }).format(date);
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (date.toDateString() === new Date().toDateString()) return t("cases.today", { time });
  if (date.toDateString() === yesterday.toDateString()) return t("cases.yesterday", { time });
  return new Intl.DateTimeFormat(localeTag(), { dateStyle: "medium" }).format(date);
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
  }, t("cases.createFailed"));
}

function openCase(item: CaseSummary): Promise<void> {
  return run(async () => {
    emit("opened", await apiRequest<AuthData>(`/api/cases/${item.id}/open`, { method: "POST" }));
  }, t("cases.openFailed"));
}

function restoreCase(item: CaseSummary): Promise<void> {
  return run(async () => {
    await apiRequest(`/api/cases/${item.id}/restore`, { method: "POST" });
    await loadCases();
  }, t("cases.reopenFailed"));
}

function exportCase(item: CaseSummary): Promise<void> {
  return run(async () => {
    const day = new Date().toLocaleDateString("sv");
    downloadBlob(await apiBlob(`/api/cases/${item.id}/export`), fileName(`${item.name} - backup ${day}`, "zip"));
  }, t("cases.exportFailed"));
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
    notice.value = t("cases.imported", { name: imported.name });
    await loadCases();
  }, t("cases.importFailed"));
}

async function deleteCase(item: CaseSummary): Promise<void> {
  const confirmed = await confirmDialog({
    title: t("cases.delete"),
    message: t("cases.deleteConfirm", { name: item.name }),
    confirmLabel: t("common.delete"),
    danger: true,
  });
  if (!confirmed) return;
  await run(async () => {
    await apiRequest<void>(`/api/cases/${item.id}`, { method: "DELETE" });
    await loadCases();
  }, t("cases.deleteFailed"));
}

onMounted(async () => {
  await run(loadCases, t("cases.loadFailed"));
  loading.value = false;
});
</script>

<template>
  <main class="shell home-shell">
    <div class="home">
      <header class="home-header">
        <svg class="home-logo" viewBox="0 0 512 512" aria-hidden="true">
          <rect width="512" height="512" rx="104" fill="#213a30" />
          <circle cx="222" cy="222" r="128" fill="none" stroke="#f7f8f4" stroke-width="40" />
          <path d="M328 328 408 408" stroke="#f7f8f4" stroke-width="64" stroke-linecap="round" />
          <circle cx="222" cy="222" r="34" fill="#9d3328" />
        </svg>
        <div class="home-title">
          <p>Sherlock Notes</p>
          <h1>{{ t('cases.title') }}</h1>
        </div>
        <div class="home-actions">
          <button type="button" class="home-import" :disabled="busy" @click="importInput?.click()"><Upload :size="15" /> {{ t('cases.import') }}</button>
          <input ref="importInput" type="file" accept=".zip,application/zip" hidden @change="importCase" />
          <button
            type="button"
            class="home-theme"
            :title="darkMode ? t('theme.useLight') : t('theme.useDark')"
            :aria-label="t('theme.dark')"
            :aria-pressed="darkMode"
            @click="applyTheme(!darkMode)"
          ><Sun v-if="darkMode" :size="17" /><Moon v-else :size="17" /></button>
          <LanguageSelect />
          <UpdateButton />
        </div>
      </header>

      <form class="home-new" @submit.prevent="createCase">
        <input v-model="newCaseName" :aria-label="t('cases.newName')" required maxlength="100" :placeholder="t('cases.newName')" />
        <button type="submit" class="primary-button" :disabled="busy"><Plus :size="17" /> {{ t('cases.create') }}</button>
      </form>

      <p v-if="notice" class="home-notice" role="status">{{ notice }}</p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <p v-if="loading" class="home-empty">{{ t('cases.loading') }}</p>

      <template v-else>
        <div v-if="activeCases.length" class="home-list">
          <div v-for="item in activeCases" :key="item.id" class="home-case">
            <button type="button" class="home-case-open" :disabled="busy" @click="openCase(item)">
              <span class="case-icon" aria-hidden="true">
                <img v-if="item.icon" :src="item.icon" alt="" />
                <Folder v-else :size="19" />
              </span>
              <span class="home-case-text">
                <strong>{{ item.name }}</strong>
                <small>{{ describe(item) }}</small>
              </span>
              <span class="home-case-go">{{ t('cases.open') }} <ChevronRight :size="15" /></span>
            </button>
            <button type="button" class="home-case-action" :disabled="busy" :title="t('cases.export')" :aria-label="t('cases.exportNamed', { name: item.name })" @click="exportCase(item)"><Download :size="16" /></button>
            <button type="button" class="home-case-action is-danger" :disabled="busy" :title="t('cases.delete')" :aria-label="t('cases.deleteNamed', { name: item.name })" @click="deleteCase(item)"><Trash2 :size="16" /></button>
          </div>
        </div>
        <p v-else-if="!error" class="home-empty">{{ t('cases.none') }}</p>

        <details v-if="archivedCases.length" class="home-archive">
          <summary><ChevronRight :size="15" /> {{ t('cases.archived', { count: archivedCases.length }) }}</summary>
          <div class="home-list">
            <div v-for="item in archivedCases" :key="item.id" class="home-case is-archived">
              <button type="button" class="home-case-open" :disabled="busy" @click="restoreCase(item)">
                <span class="case-icon" aria-hidden="true">
                  <img v-if="item.icon" :src="item.icon" alt="" />
                  <Folder v-else :size="19" />
                </span>
                <span class="home-case-text">
                  <strong>{{ item.name }}</strong>
                  <small>{{ describe(item) }}</small>
                </span>
                <span class="home-case-go">{{ t('cases.reopen') }} <RotateCcw :size="15" /></span>
              </button>
              <button type="button" class="home-case-action" :disabled="busy" :title="t('cases.export')" :aria-label="t('cases.exportNamed', { name: item.name })" @click="exportCase(item)"><Download :size="16" /></button>
              <button type="button" class="home-case-action is-danger" :disabled="busy" :title="t('cases.delete')" :aria-label="t('cases.deleteNamed', { name: item.name })" @click="deleteCase(item)"><Trash2 :size="16" /></button>
            </div>
          </div>
        </details>
      </template>

      <footer class="home-footer">
        <nav>
          <a class="home-feedback" :href="FEEDBACK_URL" target="_blank" rel="noopener" :title="t('links.feedbackHint')"><MessageSquarePlus :size="15" /> {{ t('links.feedback') }}</a>
          <a class="home-feedback" :href="REPO_URL" target="_blank" rel="noopener" :title="t('links.githubHint')"><Star :size="15" /> GitHub</a>
          <button type="button" class="home-import" :title="t('links.supportHint')" @click="supportOpen = true"><Heart :size="15" /> {{ t('links.support') }}</button>
        </nav>
        <p class="app-version">
          <template v-if="appVersion">{{ t('app.version', { version: appVersion }) }} · </template>
          <button type="button" class="changelog-link" @click="changelogOpen = true">{{ t('app.whatsNew') }}</button>
        </p>
      </footer>
    </div>
    <StarNotice />
    <SupportDialog v-if="supportOpen" @close="supportOpen = false" />
    <ChangelogDialog v-if="changelogOpen" @close="changelogOpen = false" />
  </main>
</template>
