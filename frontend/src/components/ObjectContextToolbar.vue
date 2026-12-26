<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { Bold, Italic, Minus, Plus, Pencil, Copy, Trash2, PaintBucket, Captions, CircleX, Circle, Square, Hash, Image, RectangleHorizontal, RectangleVertical } from "@lucide/vue";
import type { BoardElement, ObjectAction } from "../models/domain";
import { photoFrame } from "../board/photo";
import { PIN_COLORS, isPinOrString } from "../board/pins";
import { isFrame } from "../board/frames";
import { FONT_OPTIONS } from "../board/text-prefs";
import { LINE_STYLES } from "../board/drawing-prefs";
import LineStyleIcon from "./LineStyleIcon.vue";

const props = defineProps<{ element: BoardElement; dark: boolean; canReshape?: boolean; canCopyId?: boolean; many?: boolean; mixed?: string[] }>();
const emit = defineEmits<{
  property: [property: string, value: string | number];
  action: [action: ObjectAction];
}>();

const frames = [
  { value: "none", label: "Sem moldura", icon: Image },
  { value: "polaroid", label: "Polaroid", icon: RectangleVertical },
  { value: "instant", label: "Instantânea deitada", icon: RectangleHorizontal },
] as const;
const pinned = computed(() => isPinOrString(props.element));
const color = computed(() => {
  if (typeof props.element.content.color === "string") return props.element.content.color;
  // Text and free drawings default to the ink color; arrows and shapes to the accent.
  if (props.element.type === "text" || (props.element.type === "drawing" && !pinned.value)) return props.dark ? "#f7f8f4" : "#1d2520";
  return props.dark ? "#a8c1b2" : "#3f6654";
});

const isMixed = (property: string): boolean => props.mixed?.includes(property) ?? false;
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
    v-if="element.type !== 'shape' && element.type !== 'image'"
    type="color"
    :value="color"
    title="Cor"
    :aria-label="`Cor do objeto`"
    @change="emit('property', 'color', ($event.target as HTMLInputElement).value)"
  />

  <template v-if="pinned">
    <button
      v-for="option in PIN_COLORS"
      :key="option.value"
      type="button"
      class="pin-swatch"
      :class="{ 'is-active': color === option.value }"
      :style="{ background: option.value }"
      :title="option.label"
      :aria-label="option.label"
      @click="emit('property', 'color', option.value)"
    ></button>
  </template>

  <template v-else-if="isFrame(element)">
    <input type="color" :value="color" title="Cor da moldura" aria-label="Cor da moldura" @change="emit('property', 'color', ($event.target as HTMLInputElement).value)" />
    <button type="button" title="Renomear" aria-label="Renomear" @click="emit('action', 'edit-title')"><Pencil :size="15" /></button>
  </template>

  <template v-else-if="element.type === 'text'">
    <span class="object-context-divider" aria-hidden="true"></span>
    <select
      :value="isMixed('fontFamily') ? 'mixed' : element.content.fontFamily ?? ''"
      title="Fonte"
      aria-label="Fonte"
      @change="emit('property', 'fontFamily', ($event.target as HTMLSelectElement).value)"
    >
      <option v-if="isMixed('fontFamily')" value="mixed" disabled hidden>Várias fontes</option>
      <option value="">{{ FONT_OPTIONS[0].label }}</option>
      <option v-for="font in FONT_OPTIONS.slice(1)" :key="font.id" :value="font.family">{{ font.label }}</option>
    </select>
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
    <span class="context-size" title="Tamanho da fonte">{{ isMixed('fontSize') ? "–" : fontSize }}</span>
    <button type="button" title="Aumentar fonte" aria-label="Aumentar fonte" @click="adjust('fontSize', 2)"><Plus :size="15" /></button>
    <template v-if="!many">
      <span class="object-context-divider" aria-hidden="true"></span>
      <button type="button" title="Editar texto" aria-label="Editar texto" @click="emit('action', 'edit-text')"><Pencil :size="15" /></button>
    </template>
  </template>

  <template v-else-if="element.type === 'shape'">
    <template v-if="canReshape">
      <button type="button" title="Quadrado" aria-label="Quadrado" :class="{ 'is-active': element.content.shape !== 'circle' }" @click="element.content.shape === 'circle' && emit('property', 'shape', 'rect')"><Square :size="15" /></button>
      <button type="button" title="Círculo" aria-label="Círculo" :class="{ 'is-active': element.content.shape === 'circle' }" @click="element.content.shape !== 'circle' && emit('property', 'shape', 'circle')"><Circle :size="15" /></button>
    </template>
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
    <button type="button" title="Borda mais fina" aria-label="Borda mais fina" @click="adjust('strokeWidth', -1)"><Minus :size="15" /></button>
    <span class="context-size" title="Espessura da borda">{{ strokeWidth }}</span>
    <button type="button" title="Borda mais grossa" aria-label="Borda mais grossa" @click="adjust('strokeWidth', 1)"><Plus :size="15" /></button>
  </template>

  <template v-else-if="element.type === 'image'">
    <button
      v-for="frame in frames"
      :key="frame.value"
      type="button"
      :class="{ 'is-active': photoFrame(element) === frame.value }"
      :title="frame.label"
      :aria-label="frame.label"
      @click="emit('property', 'frame', frame.value)"
    ><component :is="frame.icon" :size="15" /></button>
    <span class="object-context-divider" aria-hidden="true"></span>
    <button type="button" title="Legenda" aria-label="Legenda" @click="emit('action', 'edit-caption')"><Captions :size="15" /></button>
    <button
      type="button"
      :class="{ 'is-active': element.content.crossed === true }"
      title="X vermelho"
      aria-label="X vermelho"
      @click="emit('property', 'crossed', element.content.crossed !== true)"
    ><CircleX :size="15" /></button>
  </template>

  <template v-else>
    <template v-if="element.type === 'drawing'">
      <span class="object-context-divider" aria-hidden="true"></span>
      <button
        v-for="style in LINE_STYLES"
        :key="style.value"
        type="button"
        :title="style.label"
        :aria-label="style.label"
        :class="{ 'is-active': (element.content.lineStyle ?? 'solid') === style.value }"
        @click="emit('property', 'lineStyle', style.value)"
      ><LineStyleIcon :kind="style.value" /></button>
    </template>
    <span class="object-context-divider" aria-hidden="true"></span>
    <button type="button" title="Linha mais fina" aria-label="Linha mais fina" @click="adjust('strokeWidth', -1)"><Minus :size="15" /></button>
    <span class="context-size" title="Espessura da linha">{{ strokeWidth }}</span>
    <button type="button" title="Linha mais grossa" aria-label="Linha mais grossa" @click="adjust('strokeWidth', 1)"><Plus :size="15" /></button>
  </template>

  <span class="object-context-divider" aria-hidden="true"></span>
  <button v-if="canCopyId" type="button" title="Copiar ID" aria-label="Copiar ID" @click="emit('action', 'copy-id')"><Hash :size="15" /></button>
  <button v-if="!many && !pinned && element.type !== 'arrow'" type="button" title="Duplicar" aria-label="Duplicar" @click="emit('action', 'duplicate')"><Copy :size="15" /></button>
  <button type="button" class="context-danger" title="Excluir" aria-label="Excluir" @click="emit('action', 'delete')"><Trash2 :size="15" /></button>
</template>
