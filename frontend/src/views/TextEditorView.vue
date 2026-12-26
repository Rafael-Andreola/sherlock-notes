<script setup lang="ts">
import { t } from "../services/i18n";
import { computed, nextTick, onMounted, ref } from "vue";

const props = defineProps<{ initialText: string }>();
const emit = defineEmits<{ save: [text: string]; cancel: [] }>();

const textarea = ref<HTMLTextAreaElement | null>(null);
const text = ref(props.initialText);
const characterCount = computed(() => text.value.length);

function resize(): void {
  if (!textarea.value) return;
  textarea.value.style.height = "0";
  textarea.value.style.height = `${Math.max(108, textarea.value.scrollHeight)}px`;
}

function handleInput(): void {
  const start = textarea.value?.selectionStart ?? text.value.length;
  const before = text.value.slice(0, start);
  const after = text.value.slice(start);
  const convertedBefore = before.replace(/(^|\n)(\s*)[-*+]\s+$/g, "$1$2• ");

  if (convertedBefore !== before) {
    text.value = convertedBefore + after;
    void nextTick(() => textarea.value?.setSelectionRange(convertedBefore.length, convertedBefore.length));
  }
  void nextTick(resize);
}

function handleKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape") {
    event.preventDefault();
    emit("cancel");
  }
  if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    emit("save", text.value);
  }
}

onMounted(async () => {
  await nextTick();
  resize();
  textarea.value?.focus();
  const end = text.value.length;
  textarea.value?.setSelectionRange(end, end);
});
</script>

<template>
  <div class="text-editor-shell">
    <header class="text-editor-header">
      <div>
        <span class="text-editor-kicker">{{ t('tools.text') }}</span>
        <strong>{{ t('editor.title') }}</strong>
      </div>
      <span class="text-editor-count">{{ characterCount }}/500</span>
    </header>

    <textarea
      ref="textarea"
      v-model="text"
      :aria-label="t('editor.field')"
      maxlength="500"
      enterkeyhint="enter"
      @input="handleInput"
      @keydown="handleKeydown"
    ></textarea>

    <footer class="text-editor-actions">
      <button type="button" class="text-editor-cancel" @click="emit('cancel')">{{ t('common.cancel') }}</button>
      <button type="button" class="text-editor-save" @click="emit('save', text)">
        <span>{{ t('editor.done') }}</span>
        <kbd>Ctrl ↵</kbd>
      </button>
    </footer>
  </div>
</template>
