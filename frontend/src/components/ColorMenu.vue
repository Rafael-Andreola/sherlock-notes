<script setup lang="ts">
import { t } from "../services/i18n";
import { onBeforeUnmount, ref, watch } from "vue";
import { recentColors, rememberColor } from "../board/recent-colors";

defineProps<{ value: string; label: string }>();
/** `preview` follows the picker while it is open; `pick` is the color chosen. */
const emit = defineEmits<{ preview: [color: string]; pick: [color: string] }>();

const open = ref(false);
const root = ref<HTMLElement>();

function choose(color: string): void {
  open.value = false;
  rememberColor(color);
  emit("pick", color);
}

function closeOutside(event: Event): void {
  if (!root.value?.contains(event.target as Node)) open.value = false;
}

function listen(active: boolean): void {
  if (active) document.addEventListener("pointerdown", closeOutside, true);
  else document.removeEventListener("pointerdown", closeOutside, true);
}
watch(open, listen);
onBeforeUnmount(() => listen(false));
</script>

<template>
  <div ref="root" class="color-menu" @keydown.esc.stop="open = false">
    <button type="button" class="color-menu-trigger" :title="t('tools.color')" :aria-label="label" :aria-expanded="open" @click="open = !open">
      <span :style="{ background: value }"></span>
    </button>
    <div v-if="open" class="color-menu-panel" role="group" :aria-label="label">
      <p>{{ recentColors.length ? t('text.recentColors') : t('text.noRecentColors') }}</p>
      <div v-if="recentColors.length" class="color-menu-recent">
        <button
          v-for="color in recentColors"
          :key="color"
          type="button"
          class="color-menu-dot"
          :style="{ background: color }"
          :title="color"
          :aria-label="color"
          @click="choose(color)"
        ></button>
      </div>
      <label>
        <input
          type="color"
          :value="value"
          @input="emit('preview', ($event.target as HTMLInputElement).value)"
          @change="choose(($event.target as HTMLInputElement).value)"
        />
        {{ t('text.otherColor') }}
      </label>
    </div>
  </div>
</template>
