<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { Bold, Italic, Minus, Plus, Pencil, Copy, Trash2, PaintBucket } from "@lucide/vue";
import type { BoardElement } from "../models/domain";

const props = defineProps<{ element: BoardElement; dark: boolean }>();
const emit = defineEmits<{
  property: [property: string, value: string | number];
  action: [action: "edit-text" | "duplicate" | "delete"];
}>();

const color = computed(() => {
  if (typeof props.element.content.color === "string") return props.element.content.color;
  if (props.element.type === "text") return props.dark ? "#f7f8f4" : "#1d2520";
  return props.dark ? "#a8c1b2" : "#3f6654";
});

const fontSize = computed(() => Number(props.element.content.fontSize ?? 18));
const strokeWidth = computed(() => Number(props.element.content.strokeWidth ?? 3));
const fillColor = computed(() => {
  const fill = props.element.content.fill;
  if (typeof fill !== "string" || fill === "transparent") return props.dark ? "#202720" : "#ffffff";
  if (/^#[0-9a-f]{6}$/i.test(fill)) return fill;
  return props.dark ? "#202720" : "#ffffff";
});
const fillIsTransparent = ref(props.element.content.fill === "transparent");
const fillBeforeTransparency = ref(
  typeof props.element.content.fill === "string" && props.element.content.fill !== "transparent"
    ? props.element.content.fill
    : props.dark ? "#202720" : "#ffffff",
);

watch(() => props.element.content.fill, (fill) => {
  fillIsTransparent.value = fill === "transparent";
  if (typeof fill === "string" && fill !== "transparent") fillBeforeTransparency.value = fill;
});

function toggleTransparency(): void {
  if (fillIsTransparent.value) {
    fillIsTransparent.value = false;
    emit("property", "fill", fillBeforeTransparency.value);
  } else {
    if (typeof props.element.content.fill === "string") {
      fillBeforeTransparency.value = props.element.content.fill;
    }
    fillIsTransparent.value = true;
    emit("property", "fill", "transparent");
  }
}

function adjust(property: "fontSize" | "strokeWidth", delta: number): void {
  const current = property === "fontSize" ? fontSize.value : strokeWidth.value;
  const limits = property === "fontSize" ? [10, 72] : [1, 12];
  emit("property", property, Math.max(limits[0], Math.min(limits[1], current + delta)));
}
</script>

<template>
  <input
    v-if="element.type !== 'shape'"
    type="color"
    :value="color"
    title="Cor"
    :aria-label="`Cor do objeto`"
    @change="emit('property', 'color', ($event.target as HTMLInputElement).value)"
  />

  <template v-if="element.type === 'text'">
    <span class="object-context-divider" aria-hidden="true"></span>
    <button
      type="button"
      :class="{ 'is-active': element.content.bold === true }"
      title="Negrito"
      aria-label="Negrito"
      @click="emit('property', 'bold', element.content.bold !== true)"
    ><Bold :size="15" /></button>
    <button
      type="button"
      :class="{ 'is-active': element.content.italic === true }"
      title="Itálico"
      aria-label="Itálico"
      @click="emit('property', 'italic', element.content.italic !== true)"
    ><Italic :size="15" /></button>
    <button type="button" title="Diminuir fonte" aria-label="Diminuir fonte" @click="adjust('fontSize', -2)"><Minus :size="15" /></button>
    <span class="context-size" title="Tamanho da fonte">{{ fontSize }}</span>
    <button type="button" title="Aumentar fonte" aria-label="Aumentar fonte" @click="adjust('fontSize', 2)"><Plus :size="15" /></button>
    <span class="object-context-divider" aria-hidden="true"></span>
    <button type="button" title="Editar texto" aria-label="Editar texto" @click="emit('action', 'edit-text')"><Pencil :size="15" /></button>
  </template>

  <template v-else-if="element.type === 'shape'">
    <span class="object-context-divider" aria-hidden="true"></span>
    <input
      type="color"
      :value="fillColor"
      title="Cor do preenchimento"
      aria-label="Cor do preenchimento"
      @change="emit('property', 'fill', ($event.target as HTMLInputElement).value)"
    />
    <button
      type="button"
      :class="{ 'is-active': fillIsTransparent }"
      :title="fillIsTransparent ? 'Restaurar preenchimento' : 'Remover preenchimento'"
      :aria-label="fillIsTransparent ? 'Restaurar preenchimento' : 'Remover preenchimento'"
      @click="toggleTransparency"
    ><PaintBucket :size="15" /></button>
    <span class="object-context-divider" aria-hidden="true"></span>
    <input
      type="color"
      :value="color"
      title="Cor da borda"
      aria-label="Cor da borda"
      @change="emit('property', 'color', ($event.target as HTMLInputElement).value)"
    />
  </template>

  <template v-else-if="element.type !== 'image'">
    <span class="object-context-divider" aria-hidden="true"></span>
    <input type="color" :value="color" title="Cor" aria-label="Cor do objeto" @change="emit('property', 'color', ($event.target as HTMLInputElement).value)" />
    <button type="button" title="Linha mais fina" aria-label="Linha mais fina" @click="adjust('strokeWidth', -1)"><Minus :size="15" /></button>
    <span class="context-size" title="Espessura da linha">{{ strokeWidth }}</span>
    <button type="button" title="Linha mais grossa" aria-label="Linha mais grossa" @click="adjust('strokeWidth', 1)"><Plus :size="15" /></button>
  </template>

  <span class="object-context-divider" aria-hidden="true"></span>
  <button type="button" title="Duplicar" aria-label="Duplicar" @click="emit('action', 'duplicate')"><Copy :size="15" /></button>
  <button type="button" class="context-danger" title="Excluir" aria-label="Excluir" @click="emit('action', 'delete')"><Trash2 :size="15" /></button>
</template>
