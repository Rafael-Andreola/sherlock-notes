<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";

const updates = window.sherlockDesktop?.updates;
const version = ref<string | null>(null);
const dismissed = ref(false);
const installing = ref(false);
let stop: (() => void) | undefined;

function install(): void {
  installing.value = true;
  void updates?.install();
}

onMounted(async () => {
  stop = updates?.onReady((ready) => {
    version.value = ready;
    dismissed.value = false;
  });
  // The download may have ended before the page was listening.
  version.value = (await updates?.readyVersion()) ?? version.value;
});
onUnmounted(() => stop?.());
</script>

<template>
  <aside v-if="version && !dismissed" class="update-notice" role="status">
    <p><strong>Versão {{ version }} pronta.</strong> Se preferir depois, ela é instalada quando você fechar o app.</p>
    <div>
      <button type="button" class="secondary-button" :disabled="installing" @click="dismissed = true">Depois</button>
      <button type="button" class="primary-button" :disabled="installing" @click="install">Reiniciar e atualizar</button>
    </div>
  </aside>
</template>
