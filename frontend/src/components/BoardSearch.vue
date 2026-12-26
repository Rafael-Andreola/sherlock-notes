<script setup lang="ts">
import { t } from "../services/i18n";
import { nextTick, onMounted, ref } from "vue";
import { ChevronDown, ChevronUp, X } from "@lucide/vue";
import type { SearchRequest, SearchResult } from "../board/search";

const emit = defineEmits<{ close: []; locate: [elementId: string] }>();

const input = ref<HTMLInputElement | null>(null);
const list = ref<HTMLElement | null>(null);
const query = ref("");
const results = ref<SearchResult[]>([]);
/** The result the board is showing; none until one is chosen. */
const current = ref(-1);

/** The board may have changed since the last search, so it is asked every time. */
function search(): void {
  const request: SearchRequest = { query: query.value, results: [] };
  window.dispatchEvent(new CustomEvent("board-search", { detail: request }));
  results.value = request.results;
}

function type(): void {
  search();
  current.value = -1;
}

function show(index: number): void {
  current.value = index;
  emit("locate", results.value[index].id);
  void nextTick(() => list.value?.querySelector(".is-current")?.scrollIntoView({ block: "nearest" }));
}

/** Goes to the next or previous result, around the ends. */
function step(direction: 1 | -1): void {
  const shownId = results.value[current.value]?.id;
  search();
  const total = results.value.length;
  if (total === 0) {
    current.value = -1;
    return;
  }
  const shown = results.value.findIndex(({ id }) => id === shownId);
  if (shown >= 0) show((shown + direction + total) % total);
  else show(direction === 1 ? 0 : total - 1);
}

function focus(): void {
  input.value?.focus();
  input.value?.select();
}

defineExpose({ focus });
onMounted(focus);
</script>

<template>
  <div class="board-search" role="search" @keydown.esc.stop="emit('close')">
    <div class="board-search-row">
      <input
        ref="input"
        v-model="query"
        type="text"
        :aria-label="t('Buscar no caso')"
        :placeholder="t('Buscar no caso')"
        autocomplete="off"
        @input="type"
        @keydown.enter.prevent="step($event.shiftKey ? -1 : 1)"
      />
      <button type="button" :title="t('Anterior (Shift+Enter)')" :aria-label="t('Resultado anterior')" :disabled="!results.length" @click="step(-1)"><ChevronUp :size="16" /></button>
      <button type="button" :title="t('Próximo (Enter)')" :aria-label="t('Próximo resultado')" :disabled="!results.length" @click="step(1)"><ChevronDown :size="16" /></button>
      <button type="button" :title="t('Fechar (Esc)')" :aria-label="t('Fechar busca')" @click="emit('close')"><X :size="16" /></button>
    </div>
    <p v-if="query.trim()" class="board-search-count" role="status">
      <template v-if="!results.length">{{ t('Nada encontrado') }}</template>
      <template v-else-if="current >= 0">{{ t('{current} de {total}', { current: current + 1, total: results.length }) }}</template>
      <template v-else>{{ results.length === 1 ? t('1 resultado') : t('{count} resultados', { count: results.length }) }}</template>
    </p>
    <ul v-if="results.length" ref="list">
      <li v-for="(result, index) in results" :key="result.id">
        <!-- The focus stays in the field, so a key typed next is not taken as a board shortcut. -->
        <button type="button" :class="{ 'is-current': index === current }" @mousedown.prevent @click="show(index)">
          <small>{{ t(result.kind) }}</small>
          <span>{{ result.before }}<mark>{{ result.match }}</mark>{{ result.after }}</span>
        </button>
      </li>
    </ul>
  </div>
</template>
