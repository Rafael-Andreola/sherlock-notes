<script setup lang="ts">
import { msg, t } from "../services/i18n";
import { computed, ref, watch } from "vue";
import { Bold, Italic, Minus, Plus, Pencil, Copy, Trash2, PaintBucket, Captions, CircleX, Circle, Square, Hash, Image, Type, ArrowUpFromLine, ArrowDownFromLine, RectangleHorizontal, RectangleVertical } from "@lucide/vue";
import type { BoardElement, ObjectAction } from "../models/domain";
import { photoFilter, photoFrame } from "../board/photo";
import { PIN_COLORS, isPinOrString, isString } from "../board/pins";
import { isFrame } from "../board/frames";
import { FONT_OPTIONS, fontLabel } from "../board/text-prefs";
import { LINE_STYLES } from "../board/drawing-prefs";
import ColorMenu from "./ColorMenu.vue";
import LineStyleIcon from "./LineStyleIcon.vue";

const props = defineProps<{ element: BoardElement; dark: boolean; canReshape?: boolean; canCopyId?: boolean; many?: boolean; mixed?: string[] }>();
const emit = defineEmits<{
  property: [property: string, value: string | number | boolean];
  action: [action: ObjectAction];
}>();

const frames = [
  { value: "none", label: msg("photo.noFrame"), icon: Image },
  { value: "polaroid", label: msg("photo.polaroid"), icon: RectangleVertical },
  { value: "instant", label: msg("photo.instant"), icon: RectangleHorizontal },
] as const;
const filters = [
  { value: "none", label: msg("photo.noFilter") },
  { value: "gray", label: msg("photo.gray") },
  { value: "sepia", label: msg("photo.sepia") },
  { value: "red", label: msg("photo.red") },
  { value: "invert", label: msg("photo.invert") },
  { value: "contrast", label: msg("photo.contrast") },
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
  <ColorMenu v-if="element.type === 'text'" :value="color" :label="t('object.color')" @pick="emit('property', 'color', $event)" />
  <input
    v-else-if="element.type !== 'shape' && element.type !== 'image'"
    type="color"
    :value="color"
    :title="t('tools.color')"
    :aria-label="t('object.color')"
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
    <template v-if="isString(element)">
      <span class="object-context-divider" aria-hidden="true"></span>
      <button type="button" :title="t('object.stringText')" :aria-label="t('object.stringText')" @click="emit('action', 'edit-string-text')"><Type :size="15" /></button>
      <template v-if="element.content.label">
        <select
          :value="element.content.fontFamily ?? ''"
          :title="t('text.font')"
          :aria-label="t('text.font')"
          @change="emit('property', 'fontFamily', ($event.target as HTMLSelectElement).value)"
        >
          <option value="">{{ fontLabel(FONT_OPTIONS[0]) }}</option>
          <option v-for="font in FONT_OPTIONS.slice(1)" :key="font.id" :value="font.family">{{ fontLabel(font) }}</option>
        </select>
        <button type="button" :title="t('object.textAbove')" :aria-label="t('object.textAbove')" :class="{ 'is-active': element.content.labelBelow !== true }" @click="emit('property', 'labelBelow', false)"><ArrowUpFromLine :size="15" /></button>
        <button type="button" :title="t('object.textBelow')" :aria-label="t('object.textBelow')" :class="{ 'is-active': element.content.labelBelow === true }" @click="emit('property', 'labelBelow', true)"><ArrowDownFromLine :size="15" /></button>
      </template>
    </template>
  </template>

  <template v-else-if="isFrame(element)">
    <input type="color" :value="color" :title="t('object.frameColor')" :aria-label="t('object.frameColor')" @change="emit('property', 'color', ($event.target as HTMLInputElement).value)" />
    <button type="button" :title="t('object.rename')" :aria-label="t('object.rename')" @click="emit('action', 'edit-title')"><Pencil :size="15" /></button>
  </template>

  <template v-else-if="element.type === 'text'">
    <span class="object-context-divider" aria-hidden="true"></span>
    <select
      :value="isMixed('fontFamily') ? 'mixed' : element.content.fontFamily ?? ''"
      :title="t('text.font')"
      :aria-label="t('text.font')"
      @change="emit('property', 'fontFamily', ($event.target as HTMLSelectElement).value)"
    >
      <option v-if="isMixed('fontFamily')" value="mixed" disabled hidden>{{ t('text.mixedFonts') }}</option>
      <option value="">{{ fontLabel(FONT_OPTIONS[0]) }}</option>
      <option v-for="font in FONT_OPTIONS.slice(1)" :key="font.id" :value="font.family">{{ fontLabel(font) }}</option>
    </select>
    <button
      type="button"
      :class="{ 'is-active': element.content.bold === true }"
      :title="t('text.bold')"
      :aria-label="t('text.bold')"
      @click="emit('property', 'bold', element.content.bold !== true)"
    ><Bold :size="15" /></button>
    <button
      type="button"
      :class="{ 'is-active': element.content.italic === true }"
      :title="t('text.italic')"
      :aria-label="t('text.italic')"
      @click="emit('property', 'italic', element.content.italic !== true)"
    ><Italic :size="15" /></button>
    <button type="button" :title="t('text.smaller')" :aria-label="t('text.smaller')" @click="adjust('fontSize', -2)"><Minus :size="15" /></button>
    <span class="context-size" :title="t('text.size')">{{ isMixed('fontSize') ? "–" : fontSize }}</span>
    <button type="button" :title="t('text.larger')" :aria-label="t('text.larger')" @click="adjust('fontSize', 2)"><Plus :size="15" /></button>
    <template v-if="!many">
      <span class="object-context-divider" aria-hidden="true"></span>
      <button type="button" :title="t('object.editText')" :aria-label="t('object.editText')" @click="emit('action', 'edit-text')"><Pencil :size="15" /></button>
    </template>
  </template>

  <template v-else-if="element.type === 'shape'">
    <template v-if="canReshape">
      <button type="button" :title="t('shape.square')" :aria-label="t('shape.square')" :class="{ 'is-active': element.content.shape !== 'circle' }" @click="element.content.shape === 'circle' && emit('property', 'shape', 'rect')"><Square :size="15" /></button>
      <button type="button" :title="t('shape.circle')" :aria-label="t('shape.circle')" :class="{ 'is-active': element.content.shape === 'circle' }" @click="element.content.shape !== 'circle' && emit('property', 'shape', 'circle')"><Circle :size="15" /></button>
    </template>
    <span class="object-context-divider" aria-hidden="true"></span>
    <input
      type="color"
      :value="fillColor"
      :title="t('shape.fillColor')"
      :aria-label="t('shape.fillColor')"
      @change="emit('property', 'fill', ($event.target as HTMLInputElement).value)"
    />
    <button
      type="button"
      :class="{ 'is-active': fillIsTransparent }"
      :title="fillIsTransparent ? t('shape.restoreFill') : t('shape.removeFill')"
      :aria-label="fillIsTransparent ? t('shape.restoreFill') : t('shape.removeFill')"
      @click="toggleTransparency"
    ><PaintBucket :size="15" /></button>
    <span class="object-context-divider" aria-hidden="true"></span>
    <input
      type="color"
      :value="color"
      :title="t('shape.borderColor')"
      :aria-label="t('shape.borderColor')"
      @change="emit('property', 'color', ($event.target as HTMLInputElement).value)"
    />
    <button type="button" :title="t('shape.thinner')" :aria-label="t('shape.thinner')" @click="adjust('strokeWidth', -1)"><Minus :size="15" /></button>
    <span class="context-size" :title="t('shape.borderWidth')">{{ strokeWidth }}</span>
    <button type="button" :title="t('shape.thicker')" :aria-label="t('shape.thicker')" @click="adjust('strokeWidth', 1)"><Plus :size="15" /></button>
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
    <select
      :value="photoFilter(element)"
      :title="t('photo.filter')"
      :aria-label="t('photo.filter')"
      @change="emit('property', 'filter', ($event.target as HTMLSelectElement).value)"
    >
      <option v-for="filter in filters" :key="filter.value" :value="filter.value">{{ t(filter.label) }}</option>
    </select>
    <select
      :value="isMixed('fontFamily') ? 'mixed' : element.content.fontFamily ?? ''"
      :title="t('text.font')"
      :aria-label="t('text.font')"
      @change="emit('property', 'fontFamily', ($event.target as HTMLSelectElement).value)"
    >
      <option v-if="isMixed('fontFamily')" value="mixed" disabled hidden>{{ t('text.mixedFonts') }}</option>
      <option value="">{{ fontLabel(FONT_OPTIONS[0]) }}</option>
      <option v-for="font in FONT_OPTIONS.slice(1)" :key="font.id" :value="font.family">{{ fontLabel(font) }}</option>
    </select>
    <span class="object-context-divider" aria-hidden="true"></span>
    <button type="button" :title="t('object.caption')" :aria-label="t('object.caption')" @click="emit('action', 'edit-caption')"><Captions :size="15" /></button>
    <button
      type="button"
      :class="{ 'is-active': element.content.crossed === true }"
      :title="t('photo.cross')"
      :aria-label="t('photo.cross')"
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
    <button type="button" :title="t('object.thinnerLine')" :aria-label="t('object.thinnerLine')" @click="adjust('strokeWidth', -1)"><Minus :size="15" /></button>
    <span class="context-size" :title="t('object.lineWidth')">{{ strokeWidth }}</span>
    <button type="button" :title="t('object.thickerLine')" :aria-label="t('object.thickerLine')" @click="adjust('strokeWidth', 1)"><Plus :size="15" /></button>
  </template>

  <span class="object-context-divider" aria-hidden="true"></span>
  <button v-if="canCopyId" type="button" :title="t('object.copyId')" :aria-label="t('object.copyId')" @click="emit('action', 'copy-id')"><Hash :size="15" /></button>
  <button v-if="!many && !pinned && element.type !== 'arrow'" type="button" :title="t('object.duplicate')" :aria-label="t('object.duplicate')" @click="emit('action', 'duplicate')"><Copy :size="15" /></button>
  <button type="button" class="context-danger" :title="t('common.delete')" :aria-label="t('common.delete')" @click="emit('action', 'delete')"><Trash2 :size="15" /></button>
</template>
