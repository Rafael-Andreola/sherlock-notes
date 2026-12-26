<script setup lang="ts">
import { LANGUAGES, language, setLanguage, t, type Language } from "../services/i18n";
</script>

<template>
  <select
    class="language-select"
    :value="language"
    :title="t('Idioma')"
    :aria-label="t('Idioma')"
    @change="setLanguage(($event.target as HTMLSelectElement).value as Language)"
  >
    <option v-for="option in LANGUAGES" :key="option.id" :value="option.id">{{ option.label }}</option>
  </select>
</template>
