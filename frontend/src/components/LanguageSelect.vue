<script setup lang="ts">
import { LANGUAGES, language, setLanguage, t } from "../services/i18n";
</script>

<template>
  <select
    class="language-select"
    :value="language"
    :title="t('app.language')"
    :aria-label="t('app.language')"
    @change="setLanguage(($event.target as HTMLSelectElement).value)"
  >
    <option v-for="option in LANGUAGES" :key="option.id" :value="option.id">{{ option.label }}</option>
  </select>
</template>
