<script setup lang="ts">
import { t } from "../services/i18n";
import { computed } from "vue";
import { BringToFront, Captions, Copy, Hash, Pencil, SendToBack, Tag, Trash2, Type } from "@lucide/vue";
import type { BoardElement, ObjectAction } from "../models/domain";
import { isPinOrString, isString } from "../board/pins";
import { isFrame } from "../board/frames";
import type { Backlink } from "../board/search";

/** `tied` is null when the element has no pin. */
const props = defineProps<{ element: BoardElement; tied: Backlink[] | null; backlinks: Backlink[] }>();
const emit = defineEmits<{ action: [action: ObjectAction]; locate: [elementId: string] }>();
const canDuplicate = computed(() => !isPinOrString(props.element) && props.element.type !== "arrow");
// Frames always stay behind, and pins and strings on top.
const canReorder = computed(() => !isPinOrString(props.element) && !isFrame(props.element));
</script>

<template>
  <button type="button" role="menuitem" @click="emit('action', 'copy-id')"><Hash :size="15" />{{ t('object.copyId') }}</button>
  <button v-if="element.type === 'text'" type="button" role="menuitem" @click="emit('action', 'edit-text')"><Pencil :size="15" />{{ t('object.editText') }}</button>
  <button v-if="element.type === 'image'" type="button" role="menuitem" @click="emit('action', 'edit-caption')"><Captions :size="15" />{{ t('object.caption') }}</button>
  <button v-if="element.type === 'image'" type="button" role="menuitem" @click="emit('action', 'edit-label')"><Tag :size="15" />{{ t('object.label') }}</button>
  <button v-if="isString(element)" type="button" role="menuitem" @click="emit('action', 'edit-string-text')"><Type :size="15" />{{ t('object.stringText') }}</button>
  <button v-if="isFrame(element)" type="button" role="menuitem" @click="emit('action', 'edit-title')"><Pencil :size="15" />{{ t('object.rename') }}</button>
  <button v-if="canDuplicate" type="button" role="menuitem" @click="emit('action', 'duplicate')"><Copy :size="15" />{{ t('object.duplicate') }}</button>
  <button v-if="canReorder" type="button" role="menuitem" @click="emit('action', 'to-front')"><BringToFront :size="15" />{{ t('object.toFront') }}</button>
  <button v-if="canReorder" type="button" role="menuitem" @click="emit('action', 'to-back')"><SendToBack :size="15" />{{ t('object.toBack') }}</button>
  <button type="button" role="menuitem" class="context-danger" @click="emit('action', 'delete')"><Trash2 :size="15" />{{ t('common.delete') }}</button>
  <div v-if="tied" class="object-menu-backlinks" role="group" :aria-label="t('links.tied')">
    <p>{{ tied.length ? t('links.tiedCount', { count: tied.length }) : t('links.noneTied') }}</p>
    <button v-for="link in tied" :key="link.id" type="button" role="menuitem" :title="t('links.goToObject')" @click="emit('locate', link.id)"><span>{{ link.text }}</span></button>
  </div>
  <!-- Pins and strings are rarely linked, so they only show this when something does. -->
  <div v-if="backlinks.length || !isPinOrString(element)" class="object-menu-backlinks" role="group" :aria-label="t('links.relatedTexts')">
    <p>{{ backlinks.length ? t('links.relatedCount', { count: backlinks.length }) : t('links.noneRelated') }}</p>
    <button v-for="link in backlinks" :key="link.id" type="button" role="menuitem" :title="t('links.goToText')" @click="emit('locate', link.id)"><span>{{ link.text }}</span></button>
  </div>
</template>
