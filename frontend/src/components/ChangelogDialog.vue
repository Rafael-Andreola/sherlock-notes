<script setup lang="ts">
import { localeTag, t } from "../services/i18n";
import { onBeforeUnmount, onMounted, ref } from "vue";
import { X } from "@lucide/vue";
import { releases } from "../services/changelog";
import { appVersion } from "../services/version";

const emit = defineEmits<{ close: [] }>();
const closeButton = ref<HTMLButtonElement | null>(null);
let previousFocus: HTMLElement | null = null;

/** The day as written in the changelog, without moving it to another time zone. */
const formatDate = (day: string): string =>
  new Date(`${day}T00:00:00`).toLocaleDateString(localeTag());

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
  <div class="help-overlay" @click.self="emit('close')">
    <section class="help-page changelog-page" role="dialog" aria-modal="true" aria-labelledby="changelog-title">
      <header>
        <h2 id="changelog-title">{{ t('app.whatsNew') }}</h2>
        <button ref="closeButton" type="button" class="help-close" :title="t('common.close')" :aria-label="t('common.close')" @click="emit('close')"><X :size="18" /></button>
      </header>
      <div class="changelog-releases">
        <article v-for="release in releases" :key="release.version">
          <h3>{{ t('app.version', { version: release.version }) }} <small>{{ formatDate(release.date) }}</small><span v-if="release.version === appVersion">{{ t('app.installed') }}</span></h3>
          <p v-for="line in release.summary" :key="line">{{ line }}</p>
          <template v-for="group in release.groups" :key="group.title">
            <h4>{{ group.title }}</h4>
            <ul>
              <li v-for="item in group.items" :key="item">{{ item }}</li>
            </ul>
          </template>
        </article>
      </div>
    </section>
  </div>
</template>
