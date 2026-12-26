<script setup lang="ts">
import { t } from "../services/i18n";
import { computed, ref } from "vue";
import { installUpdate, installing, updateState } from "../services/updates";

const dismissed = ref<string | null>(null);
const version = computed(() => (updateState.value?.status === "ready" ? updateState.value.version : null));
</script>

<template>
  <aside v-if="version && version !== dismissed" class="update-notice" role="status">
    <p><strong>{{ t('Versão {version} pronta.', { version }) }}</strong> {{ t('Se preferir depois, ela é instalada quando você fechar o app.') }}</p>
    <div>
      <button type="button" class="secondary-button" :disabled="installing" @click="dismissed = version">{{ t('Depois') }}</button>
      <button type="button" class="primary-button" :disabled="installing" @click="installUpdate">{{ t('Reiniciar e atualizar') }}</button>
    </div>
  </aside>
</template>
