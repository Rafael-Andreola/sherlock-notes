<script setup lang="ts">
import { computed } from "vue";
import { Captions, Copy, Hash, Pencil, Trash2 } from "@lucide/vue";
import type { BoardElement, ObjectAction } from "../models/domain";
import { isPinOrString } from "../board/pins";
import { isFrame } from "../board/frames";

const props = defineProps<{ element: BoardElement }>();
const emit = defineEmits<{ action: [action: ObjectAction] }>();
const canDuplicate = computed(() => !isPinOrString(props.element) && props.element.type !== "arrow");
</script>

<template>
  <button type="button" role="menuitem" @click="emit('action', 'copy-id')"><Hash :size="15" />Copiar ID</button>
  <button v-if="element.type === 'text'" type="button" role="menuitem" @click="emit('action', 'edit-text')"><Pencil :size="15" />Editar texto</button>
  <button v-if="element.type === 'image'" type="button" role="menuitem" @click="emit('action', 'edit-caption')"><Captions :size="15" />Legenda</button>
  <button v-if="isFrame(element)" type="button" role="menuitem" @click="emit('action', 'edit-title')"><Pencil :size="15" />Renomear</button>
  <button v-if="canDuplicate" type="button" role="menuitem" @click="emit('action', 'duplicate')"><Copy :size="15" />Duplicar</button>
  <button type="button" role="menuitem" class="context-danger" @click="emit('action', 'delete')"><Trash2 :size="15" />Excluir</button>
</template>
