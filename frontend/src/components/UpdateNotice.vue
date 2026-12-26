<script setup lang="ts">
import { t } from "../services/i18n";
import { computed, ref } from "vue";
import { installUpdate, installing, updateState } from "../services/updates";

const dismissed = ref<string | null>(null);
const version = computed(() => (updateState.value?.status === "ready" ? updateState.value.version : null));
</script>

<template>
  <aside v-if="version && version !== dismissed" class="update-notice" role="status">
    <p><strong>{{ t('updates.ready', { version }) }}</strong> {{ t('updates.onClose') }}</p>
    <div>
      <button type="button" class="secondary-button" :disabled="installing" @click="dismissed = version">{{ t('updates.later') }}</button>
      <button type="button" class="primary-button" :disabled="installing" @click="installUpdate">{{ t('updates.restart') }}</button>
    </div>
  </aside>
</template>
