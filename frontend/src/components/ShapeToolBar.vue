<script setup lang="ts">
import { t } from "../services/i18n";
import { Ban, Circle, Minus, Plus, Square } from "@lucide/vue";
import { shapePrefs } from "../board/shape-prefs";

defineProps<{ tool: string; dark: boolean }>();

function thicken(delta: number): void {
  shapePrefs.strokeWidth = Math.max(1, Math.min(12, shapePrefs.strokeWidth + delta));
}
</script>

<template>
  <div v-if="tool === 'shape'" class="text-tool-bar" role="group" :aria-label="t('shape.options')">
    <button type="button" :title="t('shape.squareKey')" :aria-label="t('shape.square')" :class="{ 'is-active': shapePrefs.kind === 'rect' }" :aria-pressed="shapePrefs.kind === 'rect'" @click="shapePrefs.kind = 'rect'"><Square :size="15" /></button>
    <button type="button" :title="t('shape.circleKey')" :aria-label="t('shape.circle')" :class="{ 'is-active': shapePrefs.kind === 'circle' }" :aria-pressed="shapePrefs.kind === 'circle'" @click="shapePrefs.kind = 'circle'"><Circle :size="15" /></button>
    <span class="object-context-divider" aria-hidden="true"></span>
    <span class="tool-bar-label">{{ t('shape.fill') }}</span>
    <input
      type="color"
      :title="t('shape.fillColor')"
      :aria-label="t('shape.fillColor')"
      :value="shapePrefs.fill === 'transparent' ? (dark ? '#202720' : '#ffffff') : shapePrefs.fill"
      @input="shapePrefs.fill = ($event.target as HTMLInputElement).value"
    />
    <button type="button" :title="t('shape.noFill')" :aria-label="t('shape.noFill')" :class="{ 'is-active': shapePrefs.fill === 'transparent' }" :aria-pressed="shapePrefs.fill === 'transparent'" @click="shapePrefs.fill = 'transparent'"><Ban :size="15" /></button>
    <span class="object-context-divider" aria-hidden="true"></span>
    <span class="tool-bar-label">{{ t('shape.border') }}</span>
    <input
      type="color"
      :title="t('shape.borderColor')"
      :aria-label="t('shape.borderColor')"
      :value="shapePrefs.color || (dark ? '#a8c1b2' : '#3f6654')"
      @input="shapePrefs.color = ($event.target as HTMLInputElement).value"
    />
    <button type="button" :title="t('tools.autoColor')" :class="{ 'is-active': !shapePrefs.color }" :aria-pressed="!shapePrefs.color" @click="shapePrefs.color = ''">{{ t('tools.auto') }}</button>
    <button type="button" :title="t('shape.thinner')" :aria-label="t('shape.thinner')" @click="thicken(-1)"><Minus :size="15" /></button>
    <span class="context-size" :title="t('shape.borderWidth')">{{ shapePrefs.strokeWidth }}</span>
    <button type="button" :title="t('shape.thicker')" :aria-label="t('shape.thicker')" @click="thicken(1)"><Plus :size="15" /></button>
  </div>
</template>
