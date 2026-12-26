<script setup lang="ts">
import { msg, t } from "../services/i18n";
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
  { value: "none", label: msg("Sem moldura"), icon: Image },
  { value: "polaroid", label: msg("Polaroid"), icon: RectangleVertical },
  { value: "instant", label: msg("Instantânea deitada"), icon: RectangleHorizontal },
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
    :title="t('Cor')"
    :aria-label="t('Cor do objeto')"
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
      :title="t(option.label)"
      :aria-label="t(option.label)"
      @click="emit('property', 'color', option.value)"
    ></button>
  </template>

  <template v-else-if="isFrame(element)">
    <input type="color" :value="color" :title="t('Cor da moldura')" :aria-label="t('Cor da moldura')" @change="emit('property', 'color', ($event.target as HTMLInputElement).value)" />
    <button type="button" :title="t('Renomear')" :aria-label="t('Renomear')" @click="emit('action', 'edit-title')"><Pencil :size="15" /></button>
  </template>

  <template v-else-if="element.type === 'text'">
    <span class="object-context-divider" aria-hidden="true"></span>
    <select
      :value="isMixed('fontFamily') ? 'mixed' : element.content.fontFamily ?? ''"
      :title="t('Fonte')"
      :aria-label="t('Fonte')"
      @change="emit('property', 'fontFamily', ($event.target as HTMLSelectElement).value)"
    >
      <option v-if="isMixed('fontFamily')" value="mixed" disabled hidden>{{ t('Várias fontes') }}</option>
      <option value="">{{ t(FONT_OPTIONS[0].label) }}</option>
      <option v-for="font in FONT_OPTIONS.slice(1)" :key="font.id" :value="font.family">{{ t(font.label) }}</option>
    </select>
    <button
      type="button"
      :class="{ 'is-active': element.content.bold === true }"
      :title="t('Negrito')"
      :aria-label="t('Negrito')"
      @click="emit('property', 'bold', element.content.bold !== true)"
    ><Bold :size="15" /></button>
    <button
      type="button"
      :class="{ 'is-active': element.content.italic === true }"
      :title="t('Itálico')"
      :aria-label="t('Itálico')"
      @click="emit('property', 'italic', element.content.italic !== true)"
    ><Italic :size="15" /></button>
    <button type="button" :title="t('Diminuir fonte')" :aria-label="t('Diminuir fonte')" @click="adjust('fontSize', -2)"><Minus :size="15" /></button>
    <span class="context-size" :title="t('Tamanho da fonte')">{{ isMixed('fontSize') ? "–" : fontSize }}</span>
    <button type="button" :title="t('Aumentar fonte')" :aria-label="t('Aumentar fonte')" @click="adjust('fontSize', 2)"><Plus :size="15" /></button>
    <template v-if="!many">
      <span class="object-context-divider" aria-hidden="true"></span>
      <button type="button" :title="t('Editar texto')" :aria-label="t('Editar texto')" @click="emit('action', 'edit-text')"><Pencil :size="15" /></button>
    </template>
  </template>

  <template v-else-if="element.type === 'shape'">
    <template v-if="canReshape">
      <button type="button" :title="t('Quadrado')" :aria-label="t('Quadrado')" :class="{ 'is-active': element.content.shape !== 'circle' }" @click="element.content.shape === 'circle' && emit('property', 'shape', 'rect')"><Square :size="15" /></button>
      <button type="button" :title="t('Círculo')" :aria-label="t('Círculo')" :class="{ 'is-active': element.content.shape === 'circle' }" @click="element.content.shape !== 'circle' && emit('property', 'shape', 'circle')"><Circle :size="15" /></button>
    </template>
    <span class="object-context-divider" aria-hidden="true"></span>
    <input
      type="color"
      :value="fillColor"
      :title="t('Cor do preenchimento')"
      :aria-label="t('Cor do preenchimento')"
      @change="emit('property', 'fill', ($event.target as HTMLInputElement).value)"
    />
    <button
      type="button"
      :class="{ 'is-active': fillIsTransparent }"
      :title="fillIsTransparent ? t('Restaurar preenchimento') : t('Remover preenchimento')"
      :aria-label="fillIsTransparent ? t('Restaurar preenchimento') : t('Remover preenchimento')"
      @click="toggleTransparency"
    ><PaintBucket :size="15" /></button>
    <span class="object-context-divider" aria-hidden="true"></span>
    <input
      type="color"
      :value="color"
      :title="t('Cor da borda')"
      :aria-label="t('Cor da borda')"
      @change="emit('property', 'color', ($event.target as HTMLInputElement).value)"
    />
    <button type="button" :title="t('Borda mais fina')" :aria-label="t('Borda mais fina')" @click="adjust('strokeWidth', -1)"><Minus :size="15" /></button>
    <span class="context-size" :title="t('Espessura da borda')">{{ strokeWidth }}</span>
    <button type="button" :title="t('Borda mais grossa')" :aria-label="t('Borda mais grossa')" @click="adjust('strokeWidth', 1)"><Plus :size="15" /></button>
  </template>

  <template v-else-if="element.type === 'image'">
    <button
      v-for="frame in frames"
      :key="frame.value"
      type="button"
      :class="{ 'is-active': photoFrame(element) === frame.value }"
      :title="t(frame.label)"
      :aria-label="t(frame.label)"
      @click="emit('property', 'frame', frame.value)"
    ><component :is="frame.icon" :size="15" /></button>
    <span class="object-context-divider" aria-hidden="true"></span>
    <button type="button" :title="t('Legenda')" :aria-label="t('Legenda')" @click="emit('action', 'edit-caption')"><Captions :size="15" /></button>
    <button
      type="button"
      :class="{ 'is-active': element.content.crossed === true }"
      :title="t('X vermelho')"
      :aria-label="t('X vermelho')"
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
        :title="t(style.label)"
        :aria-label="t(style.label)"
        :class="{ 'is-active': (element.content.lineStyle ?? 'solid') === style.value }"
        @click="emit('property', 'lineStyle', style.value)"
      ><LineStyleIcon :kind="style.value" /></button>
    </template>
    <span class="object-context-divider" aria-hidden="true"></span>
    <button type="button" :title="t('Linha mais fina')" :aria-label="t('Linha mais fina')" @click="adjust('strokeWidth', -1)"><Minus :size="15" /></button>
    <span class="context-size" :title="t('Espessura da linha')">{{ strokeWidth }}</span>
    <button type="button" :title="t('Linha mais grossa')" :aria-label="t('Linha mais grossa')" @click="adjust('strokeWidth', 1)"><Plus :size="15" /></button>
  </template>

  <span class="object-context-divider" aria-hidden="true"></span>
  <button v-if="canCopyId" type="button" :title="t('Copiar ID')" :aria-label="t('Copiar ID')" @click="emit('action', 'copy-id')"><Hash :size="15" /></button>
  <button v-if="!many && !pinned && element.type !== 'arrow'" type="button" :title="t('Duplicar')" :aria-label="t('Duplicar')" @click="emit('action', 'duplicate')"><Copy :size="15" /></button>
  <button type="button" class="context-danger" :title="t('Excluir')" :aria-label="t('Excluir')" @click="emit('action', 'delete')"><Trash2 :size="15" /></button>
</template>
