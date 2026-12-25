<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";
import { LocateFixed } from "@lucide/vue";
import type { AuthData, CaseImage } from "../models/domain";
import { apiRequest } from "../services/api";

const props = defineProps<{ auth: AuthData }>();
defineEmits<{ locate: [elementId: string] }>();

const images = ref<CaseImage[]>([]);
const loading = ref(true);
const error = ref("");
const opened = ref<CaseImage | null>(null);

function closeOnEscape(event: KeyboardEvent): void {
  if (event.key === "Escape") opened.value = null;
}

onMounted(async () => {
  window.addEventListener("keydown", closeOnEscape);
  try {
    images.value = await apiRequest<CaseImage[]>(`/api/board/images?session_id=${props.auth.session.id}`, {
      headers: { Authorization: `Bearer ${props.auth.token}` },
    });
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : "Não foi possível carregar as imagens";
  }
  loading.value = false;
});

onUnmounted(() => window.removeEventListener("keydown", closeOnEscape));
</script>

<template>
  <section class="images-section" role="tabpanel">
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-else-if="loading" class="images-empty">Carregando imagens...</p>
    <p v-else-if="images.length === 0" class="images-empty">Nenhuma imagem ainda. Cole um print no quadro com Ctrl+V.</p>
    <ul v-else class="images-grid">
      <li v-for="image in images" :key="image.src">
        <button type="button" :title="image.name || 'Ampliar imagem'" @click="opened = image">
          <img :src="image.src" :alt="image.name" loading="lazy" />
          <strong>{{ image.name || "Imagem" }}</strong>
          <small>{{ image.places.join(", ") }}</small>
        </button>
        <button
          v-if="image.element_id"
          type="button"
          class="image-locate"
          title="Ver no quadro"
          aria-label="Ver no quadro"
          @click="$emit('locate', image.element_id)"
        ><LocateFixed :size="16" /></button>
      </li>
    </ul>

    <div v-if="opened" class="image-viewer" role="dialog" aria-modal="true" aria-label="Imagem ampliada" @click="opened = null">
      <img :src="opened.src" :alt="opened.name" />
      <button type="button" class="secondary-button">Fechar</button>
    </div>
  </section>
</template>
