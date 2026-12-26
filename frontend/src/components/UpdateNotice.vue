<script setup lang="ts">
import { computed, ref } from "vue";
import { installUpdate, installing, updateState } from "../services/updates";

const dismissed = ref<string | null>(null);
const version = computed(() => (updateState.value?.status === "ready" ? updateState.value.version : null));
</script>

<template>
  <aside v-if="version && version !== dismissed" class="update-notice" role="status">
    <p><strong>Versão {{ version }} pronta.</strong> Se preferir depois, ela é instalada quando você fechar o app.</p>
    <div>
      <button type="button" class="secondary-button" :disabled="installing" @click="dismissed = version">Depois</button>
      <button type="button" class="primary-button" :disabled="installing" @click="installUpdate">Reiniciar e atualizar</button>
    </div>
  </aside>
</template>
