<script setup lang="ts">
import { computed } from "vue";
import { Captions, Copy, Hash, Pencil, Trash2 } from "@lucide/vue";
import type { BoardElement, ObjectAction } from "../models/domain";
import { isPinOrString } from "../board/pins";
import { isFrame } from "../board/frames";
import type { Backlink } from "../board/search";

const props = defineProps<{ element: BoardElement; backlinks: Backlink[] }>();
const emit = defineEmits<{ action: [action: ObjectAction]; locate: [elementId: string] }>();
const canDuplicate = computed(() => !isPinOrString(props.element) && props.element.type !== "arrow");
</script>

<template>
  <button type="button" role="menuitem" @click="emit('action', 'copy-id')"><Hash :size="15" />Copiar ID</button>
  <button v-if="element.type === 'text'" type="button" role="menuitem" @click="emit('action', 'edit-text')"><Pencil :size="15" />Editar texto</button>
  <button v-if="element.type === 'image'" type="button" role="menuitem" @click="emit('action', 'edit-caption')"><Captions :size="15" />Legenda</button>
  <button v-if="isFrame(element)" type="button" role="menuitem" @click="emit('action', 'edit-title')"><Pencil :size="15" />Renomear</button>
  <button v-if="canDuplicate" type="button" role="menuitem" @click="emit('action', 'duplicate')"><Copy :size="15" />Duplicar</button>
  <button type="button" role="menuitem" class="context-danger" @click="emit('action', 'delete')"><Trash2 :size="15" />Excluir</button>
  <!-- Pins and strings are rarely linked, so they only show this when something does. -->
  <div v-if="backlinks.length || !isPinOrString(element)" class="object-menu-backlinks" role="group" aria-label="Textos relacionados">
    <p>{{ backlinks.length ? `Relacionados (${backlinks.length})` : "Nenhum texto relacionado" }}</p>
    <button v-for="link in backlinks" :key="link.id" type="button" role="menuitem" title="Ir até o texto" @click="emit('locate', link.id)"><span>{{ link.text }}</span></button>
  </div>
</template>
