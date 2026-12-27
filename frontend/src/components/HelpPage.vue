<script setup lang="ts">
import { msg, t } from "../services/i18n";
import { onMounted, onUnmounted, ref } from "vue";
import { X } from "@lucide/vue";
import { TOOLS } from "../board/shortcuts";
import { FEEDBACK_URL } from "../services/feedback";
import { appVersion } from "../services/version";

const emit = defineEmits<{ close: [] }>();
const closeButton = ref<HTMLButtonElement | null>(null);

const tools = ["select", "text", "shape", "frame", "pin", "string", "drawing", "pan"].map((id) => ({ id, ...TOOLS[id] }));

const sections = [
  { title: msg("session.board"), items: [
    msg("help.board.paste"),
    msg("help.board.replaceImage"),
    msg("help.board.create"),
    msg("help.board.doubleClick"),
    msg("help.board.drawing"),
    msg("help.board.topBar"),
    msg("help.board.context"),
    msg("help.board.pan"),
    msg("help.board.wheel"),
    msg("help.board.edges"),
    msg("help.board.search"),
    msg("help.board.zoom"),
    msg("help.board.export"),
  ] },
  { title: msg("inbox.setting"), items: [
    msg("help.inbox.capture"),
    msg("help.inbox.where"),
    msg("help.inbox.place"),
    msg("help.inbox.off"),
  ] },
  { title: msg("help.selection.title"), items: [
    msg("help.selection.add"),
    msg("help.selection.keys"),
    msg("help.selection.escape"),
  ] },
  { title: msg("tools.text"), items: [
    msg("help.text.edit"),
    msg("help.text.width"),
    msg("help.text.several"),
    msg("help.text.markdown"),
    msg("help.text.tasks"),
    msg("help.text.links"),
    msg("help.text.related"),
  ] },
  { title: msg("session.images"), items: [
    msg("help.images.drop"),
    msg("help.images.caption"),
    msg("help.images.frames"),
    msg("help.images.tab"),
    msg("help.images.label"),
  ] },
  { title: msg("help.frames.title"), items: [
    msg("help.frames.draw"),
    msg("help.frames.move"),
    msg("help.frames.rename"),
    msg("help.frames.delete"),
  ] },
  { title: msg("help.pins.title"), items: [
    msg("help.pins.stick"),
    msg("help.pins.connect"),
    msg("help.pins.label"),
    msg("help.pins.tied"),
  ] },
  { title: msg("help.cases.title"), items: [
    msg("help.cases.settings"),
    msg("help.cases.backup"),
    msg("help.cases.language"),
  ] },
  { title: msg("help.updates.title"), items: [
    msg("help.updates.auto"),
    msg("help.updates.button"),
    msg("help.updates.apply"),
  ] },
];

// Capturing keeps the board shortcuts, such as Delete, from acting behind the page.
function onKey(event: KeyboardEvent): void {
  event.stopPropagation();
  if (event.key === "Escape") emit("close");
}

onMounted(() => {
  window.addEventListener("keydown", onKey, true);
  closeButton.value?.focus();
});
onUnmounted(() => window.removeEventListener("keydown", onKey, true));
</script>

<template>
  <div class="help-overlay" @click.self="emit('close')">
    <section class="help-page" role="dialog" aria-modal="true" aria-labelledby="help-title">
      <header>
        <h2 id="help-title">{{ t('help.title') }} <span v-if="appVersion" class="app-version">{{ t('app.version', { version: appVersion }) }}</span></h2>
        <button ref="closeButton" type="button" class="help-close" :title="t('common.close')" :aria-label="t('common.close')" @click="emit('close')"><X :size="18" /></button>
      </header>
      <p class="help-feedback">{{ t('help.bugQuestion') }} <a :href="FEEDBACK_URL" target="_blank" rel="noopener">{{ t('help.bugLink') }}</a>.</p>
      <div class="help-sections">
        <article>
          <h3>{{ t('help.shortcuts') }}</h3>
          <ul class="help-shortcuts">
            <li v-for="tool in tools" :key="tool.id"><kbd>{{ tool.key }}</kbd>{{ t(tool.label) }}</li>
            <li><kbd>Ctrl+F</kbd>{{ t('search.title') }}</li>
            <li><kbd>Ctrl+Alt+S</kbd>{{ t('help.captureKey') }}</li>
          </ul>
        </article>
        <article v-for="section in sections" :key="section.title">
          <h3>{{ t(section.title) }}</h3>
          <ul>
            <li v-for="item in section.items" :key="item">{{ t(item) }}</li>
          </ul>
        </article>
      </div>
    </section>
  </div>
</template>
