<script setup lang="ts">
import type { LineStyle } from "../board/drawing-prefs";

defineProps<{ kind: LineStyle }>();

const DASHES: Record<LineStyle, string> = { solid: "none", dashed: "4 3", dotted: "0.1 4" };
</script>

<template>
  <svg width="17" height="15" viewBox="0 0 17 15" aria-hidden="true">
    <line x1="1.5" y1="7.5" x2="15.5" y2="7.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" :stroke-dasharray="DASHES[kind]" />
  </svg>
</template>
