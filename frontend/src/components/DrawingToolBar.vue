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
  <div v-if="tool === 'drawing'" class="text-tool-bar" role="group" :aria-label="t('drawing.options')">
    <input
      type="color"
      :title="t('drawing.color')"
      :aria-label="t('drawing.color')"
      :value="drawingPrefs.color || (dark ? '#f7f8f4' : '#1d2520')"
      @input="drawingPrefs.color = ($event.target as HTMLInputElement).value"
    />
    <button type="button" :title="t('tools.autoColor')" :class="{ 'is-active': !drawingPrefs.color }" :aria-pressed="!drawingPrefs.color" @click="drawingPrefs.color = ''">{{ t('tools.auto') }}</button>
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
    <button type="button" :title="t('drawing.thinner')" :aria-label="t('drawing.thinner')" @click="thicken(-1)"><Minus :size="15" /></button>
    <span class="context-size" :title="t('drawing.width')">{{ drawingPrefs.strokeWidth }}</span>
    <button type="button" :title="t('drawing.thicker')" :aria-label="t('drawing.thicker')" @click="thicken(1)"><Plus :size="15" /></button>
  </div>
</template>
