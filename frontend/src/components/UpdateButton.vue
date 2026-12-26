<script setup lang="ts">
import { t } from "../services/i18n";
import { computed, ref } from "vue";
import { CircleArrowDown, CircleCheck, LoaderCircle } from "@lucide/vue";
import { checkForUpdates, installUpdate, installing, updateState } from "../services/updates";

/** A check can end at once, and then the click would seem to do nothing. */
const MIN_CHECK_MS = 800;
const waiting = ref(false);

const status = computed(() => {
  const current = updateState.value?.status;
  return waiting.value && current === "current" ? "checking" : current;
});

const label = computed(() => {
  const version = updateState.value?.version;
  switch (status.value) {
    case "checking": return t("updates.checking");
    case "downloading": return t("updates.downloading", { version: version ?? "" });
    case "ready": return t("updates.install", { version: version ?? "" });
    default: return t("updates.current");
  }
});

function click(): void {
  if (status.value === "ready") {
    installUpdate();
    return;
  }
  waiting.value = true;
  setTimeout(() => (waiting.value = false), MIN_CHECK_MS);
  checkForUpdates();
}
</script>

<template>
  <button
    v-if="status"
    type="button"
    class="update-button"
    :class="`is-${status}`"
    :title="label"
    :aria-label="label"
    :disabled="installing || status === 'checking' || status === 'downloading'"
    @click="click"
  >
    <CircleCheck v-if="status === 'current'" :size="17" />
    <CircleArrowDown v-else-if="status === 'ready'" :size="17" />
    <LoaderCircle v-else class="spin" :size="17" />
    <span v-if="status === 'ready'">{{ t('updates.update') }}</span>
  </button>
</template>
