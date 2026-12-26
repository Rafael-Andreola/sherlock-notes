<script setup lang="ts">
import { t } from "../services/i18n";
import { computed } from "vue";
import { PIN_COLORS, pinPrefs } from "../board/pins";

const props = defineProps<{ tool: string }>();
const kind = computed(() => (props.tool === "string" ? "string" : "pin"));
</script>

<template>
  <div v-if="tool === 'pin' || tool === 'string'" class="pin-color-bar" role="group" :aria-label="kind === 'pin' ? t('Cor do alfinete') : t('Cor da linha')">
    <span>{{ kind === 'pin' ? t('Clique para cravar o alfinete') : t('Ligue um alfinete a outro') }}</span>
    <button
      v-for="color in PIN_COLORS"
      :key="color.value"
      type="button"
      class="pin-swatch"
      :class="{ 'is-active': pinPrefs[kind] === color.value }"
      :style="{ background: color.value }"
      :title="t(color.label)"
      :aria-label="t(color.label)"
      :aria-pressed="pinPrefs[kind] === color.value"
      @click="pinPrefs[kind] = color.value"
    ></button>
  </div>
</template>
