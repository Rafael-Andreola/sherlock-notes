<script setup lang="ts">
import { Bold, Italic, Minus, Plus } from "@lucide/vue";
import { FONT_OPTIONS, textPrefs } from "../board/text-prefs";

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
  <div v-if="tool === 'text'" class="text-tool-bar" role="group" aria-label="Opções do texto" @mousedown="keepTextFocus">
    <select v-model="textPrefs.fontFamily" title="Fonte" aria-label="Fonte">
      <option value="">{{ FONT_OPTIONS[0].label }}</option>
      <option v-for="font in FONT_OPTIONS.slice(1)" :key="font.id" :value="font.family">{{ font.label }}</option>
    </select>
    <span class="object-context-divider" aria-hidden="true"></span>
    <button type="button" title="Diminuir fonte" aria-label="Diminuir fonte" @click="resize(-2)"><Minus :size="15" /></button>
    <span class="context-size" title="Tamanho da fonte">{{ textPrefs.fontSize }}</span>
    <button type="button" title="Aumentar fonte" aria-label="Aumentar fonte" @click="resize(2)"><Plus :size="15" /></button>
    <span class="object-context-divider" aria-hidden="true"></span>
    <button type="button" title="Negrito" aria-label="Negrito" :class="{ 'is-active': textPrefs.bold }" :aria-pressed="textPrefs.bold" @click="textPrefs.bold = !textPrefs.bold"><Bold :size="15" /></button>
    <button type="button" title="Itálico" aria-label="Itálico" :class="{ 'is-active': textPrefs.italic }" :aria-pressed="textPrefs.italic" @click="textPrefs.italic = !textPrefs.italic"><Italic :size="15" /></button>
    <span class="object-context-divider" aria-hidden="true"></span>
    <input
      type="color"
      title="Cor"
      aria-label="Cor do texto"
      :value="textPrefs.color || (dark ? '#f7f8f4' : '#1d2520')"
      @input="textPrefs.color = ($event.target as HTMLInputElement).value"
    />
    <button type="button" title="Cor automática (segue o tema)" :class="{ 'is-active': !textPrefs.color }" :aria-pressed="!textPrefs.color" @click="textPrefs.color = ''">Auto</button>
  </div>
</template>
