<script setup lang="ts">
import { computed } from "vue";
import { PIN_COLORS, pinPrefs } from "../board/pins";

const props = defineProps<{ tool: string }>();
const kind = computed(() => (props.tool === "string" ? "string" : "pin"));
</script>

<template>
  <div v-if="tool === 'pin' || tool === 'string'" class="pin-color-bar" role="group" :aria-label="kind === 'pin' ? 'Cor do alfinete' : 'Cor da linha'">
    <span>{{ kind === "pin" ? "Clique para cravar o alfinete" : "Ligue um alfinete a outro" }}</span>
    <button
      v-for="color in PIN_COLORS"
      :key="color.value"
      type="button"
      class="pin-swatch"
      :class="{ 'is-active': pinPrefs[kind] === color.value }"
      :style="{ background: color.value }"
      :title="color.label"
      :aria-label="color.label"
      :aria-pressed="pinPrefs[kind] === color.value"
      @click="pinPrefs[kind] = color.value"
    ></button>
  </div>
</template>
