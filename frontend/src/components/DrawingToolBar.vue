<script setup lang="ts">
import { t } from "../services/i18n";
import { Minus, Plus } from "@lucide/vue";
import { LINE_STYLES, drawingPrefs } from "../board/drawing-prefs";
import LineStyleIcon from "./LineStyleIcon.vue";

defineProps<{ tool: string; dark: boolean }>();

function thicken(delta: number): void {
  drawingPrefs.strokeWidth = Math.max(1, Math.min(12, drawingPrefs.strokeWidth + delta));
}
</script>

<template>
  <div v-if="tool === 'drawing'" class="text-tool-bar" role="group" :aria-label="t('Opções do desenho')">
    <input
      type="color"
      :title="t('Cor do traço')"
      :aria-label="t('Cor do traço')"
      :value="drawingPrefs.color || (dark ? '#f7f8f4' : '#1d2520')"
      @input="drawingPrefs.color = ($event.target as HTMLInputElement).value"
    />
    <button type="button" :title="t('Cor automática (segue o tema)')" :class="{ 'is-active': !drawingPrefs.color }" :aria-pressed="!drawingPrefs.color" @click="drawingPrefs.color = ''">{{ t('Auto') }}</button>
    <span class="object-context-divider" aria-hidden="true"></span>
    <button
      v-for="style in LINE_STYLES"
      :key="style.value"
      type="button"
      :title="t(style.label)"
      :aria-label="t(style.label)"
      :class="{ 'is-active': drawingPrefs.lineStyle === style.value }"
      :aria-pressed="drawingPrefs.lineStyle === style.value"
      @click="drawingPrefs.lineStyle = style.value"
    ><LineStyleIcon :kind="style.value" /></button>
    <span class="object-context-divider" aria-hidden="true"></span>
    <button type="button" :title="t('Traço mais fino')" :aria-label="t('Traço mais fino')" @click="thicken(-1)"><Minus :size="15" /></button>
    <span class="context-size" :title="t('Espessura do traço')">{{ drawingPrefs.strokeWidth }}</span>
    <button type="button" :title="t('Traço mais grosso')" :aria-label="t('Traço mais grosso')" @click="thicken(1)"><Plus :size="15" /></button>
  </div>
</template>
