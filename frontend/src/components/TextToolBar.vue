<script setup lang="ts">
import { t } from "../services/i18n";
import { Bold, Italic, Minus, Plus } from "@lucide/vue";
import { FONT_OPTIONS, fontLabel, textPrefs } from "../board/text-prefs";

defineProps<{ tool: string; dark: boolean }>();

function resize(delta: number): void {
  textPrefs.fontSize = Math.max(10, Math.min(72, textPrefs.fontSize + delta));
}

/** Clicking the bar must not take the caret out of a text being typed. */
function keepTextFocus(event: MouseEvent): void {
  if (!(event.target as Element).closest("select, input")) event.preventDefault();
}
</script>

<template>
  <div v-if="tool === 'text'" class="text-tool-bar" role="group" :aria-label="t('text.options')" @mousedown="keepTextFocus">
    <select v-model="textPrefs.fontFamily" :title="t('text.font')" :aria-label="t('text.font')">
      <option value="">{{ fontLabel(FONT_OPTIONS[0]) }}</option>
      <option v-for="font in FONT_OPTIONS.slice(1)" :key="font.id" :value="font.family">{{ fontLabel(font) }}</option>
    </select>
    <span class="object-context-divider" aria-hidden="true"></span>
    <button type="button" :title="t('text.smaller')" :aria-label="t('text.smaller')" @click="resize(-2)"><Minus :size="15" /></button>
    <span class="context-size" :title="t('text.size')">{{ textPrefs.fontSize }}</span>
    <button type="button" :title="t('text.larger')" :aria-label="t('text.larger')" @click="resize(2)"><Plus :size="15" /></button>
    <span class="object-context-divider" aria-hidden="true"></span>
    <button type="button" :title="t('text.bold')" :aria-label="t('text.bold')" :class="{ 'is-active': textPrefs.bold }" :aria-pressed="textPrefs.bold" @click="textPrefs.bold = !textPrefs.bold"><Bold :size="15" /></button>
    <button type="button" :title="t('text.italic')" :aria-label="t('text.italic')" :class="{ 'is-active': textPrefs.italic }" :aria-pressed="textPrefs.italic" @click="textPrefs.italic = !textPrefs.italic"><Italic :size="15" /></button>
    <span class="object-context-divider" aria-hidden="true"></span>
    <input
      type="color"
      :title="t('tools.color')"
      :aria-label="t('text.color')"
      :value="textPrefs.color || (dark ? '#f7f8f4' : '#1d2520')"
      @input="textPrefs.color = ($event.target as HTMLInputElement).value"
    />
    <button type="button" :title="t('tools.autoColor')" :class="{ 'is-active': !textPrefs.color }" :aria-pressed="!textPrefs.color" @click="textPrefs.color = ''">{{ t('tools.auto') }}</button>
  </div>
</template>
