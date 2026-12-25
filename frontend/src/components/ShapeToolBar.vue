<script setup lang="ts">
import { Ban, Circle, Minus, Plus, Square } from "@lucide/vue";
import { shapePrefs } from "../board/shape-prefs";

defineProps<{ tool: string; dark: boolean }>();

function thicken(delta: number): void {
  shapePrefs.strokeWidth = Math.max(1, Math.min(12, shapePrefs.strokeWidth + delta));
}
</script>

<template>
  <div v-if="tool === 'shape'" class="text-tool-bar" role="group" aria-label="Opções da forma">
    <button type="button" title="Quadrado (C)" aria-label="Quadrado" :class="{ 'is-active': shapePrefs.kind === 'rect' }" :aria-pressed="shapePrefs.kind === 'rect'" @click="shapePrefs.kind = 'rect'"><Square :size="15" /></button>
    <button type="button" title="Círculo (O)" aria-label="Círculo" :class="{ 'is-active': shapePrefs.kind === 'circle' }" :aria-pressed="shapePrefs.kind === 'circle'" @click="shapePrefs.kind = 'circle'"><Circle :size="15" /></button>
    <span class="object-context-divider" aria-hidden="true"></span>
    <span class="tool-bar-label">Fundo</span>
    <input
      type="color"
      title="Cor do preenchimento"
      aria-label="Cor do preenchimento"
      :value="shapePrefs.fill === 'transparent' ? (dark ? '#202720' : '#ffffff') : shapePrefs.fill"
      @input="shapePrefs.fill = ($event.target as HTMLInputElement).value"
    />
    <button type="button" title="Sem preenchimento" aria-label="Sem preenchimento" :class="{ 'is-active': shapePrefs.fill === 'transparent' }" :aria-pressed="shapePrefs.fill === 'transparent'" @click="shapePrefs.fill = 'transparent'"><Ban :size="15" /></button>
    <span class="object-context-divider" aria-hidden="true"></span>
    <span class="tool-bar-label">Borda</span>
    <input
      type="color"
      title="Cor da borda"
      aria-label="Cor da borda"
      :value="shapePrefs.color || (dark ? '#a8c1b2' : '#3f6654')"
      @input="shapePrefs.color = ($event.target as HTMLInputElement).value"
    />
    <button type="button" title="Cor automática (segue o tema)" :class="{ 'is-active': !shapePrefs.color }" :aria-pressed="!shapePrefs.color" @click="shapePrefs.color = ''">Auto</button>
    <button type="button" title="Borda mais fina" aria-label="Borda mais fina" @click="thicken(-1)"><Minus :size="15" /></button>
    <span class="context-size" title="Espessura da borda">{{ shapePrefs.strokeWidth }}</span>
    <button type="button" title="Borda mais grossa" aria-label="Borda mais grossa" @click="thicken(1)"><Plus :size="15" /></button>
  </div>
</template>
