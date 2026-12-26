<script setup lang="ts">
import { t } from "../services/i18n";
import { computed, ref } from "vue";
import { Star } from "@lucide/vue";
import { REPO_URL } from "../services/feedback";
import { updateState } from "../services/updates";

const STORAGE_KEY = "sherlock-notes-star-notice";

const answered = ref(localStorage.getItem(STORAGE_KEY) !== null);
// The update notice takes the same corner, and matters more.
const visible = computed(() => !answered.value && updateState.value?.status !== "ready");

/** Either answer is final: the notice does not ask again. */
function answer(): void {
  answered.value = true;
  localStorage.setItem(STORAGE_KEY, "answered");
}
</script>

<template>
  <aside v-if="visible" class="update-notice star-notice" role="status">
    <p><strong>{{ t('Gostando do Sherlock Notes?') }}</strong> {{ t('Se puder, marque o projeto com uma estrela no GitHub. Isso ajuda muito.') }}</p>
    <div>
      <button type="button" class="secondary-button" @click="answer">{{ t('Agora não') }}</button>
      <a class="primary-button" :href="REPO_URL" target="_blank" rel="noopener" @click="answer"><Star :size="15" /> {{ t('Dar estrela') }}</a>
    </div>
  </aside>
</template>
