import { createApp } from "vue";
import TextEditorView from "../views/TextEditorView.vue";
import { markdownToPlainText } from "../services/markdown";

export function openTextEditor(
  initialText: string,
  position: { x: number; y: number },
  onSave: (text: string) => void,
  targetContainer?: HTMLElement | null,
): void {
  document.querySelector(".inline-text-editor")?.remove();
  const isDesktop = window.matchMedia("(pointer: fine) and (min-width: 761px)").matches;

  const container = targetContainer ?? document.querySelector<HTMLDivElement>("#board-stage")?.parentElement;
  if (!container) return;

  if (isDesktop) {
    const editor = document.createElement("div");
    editor.className = "inline-text-editor inline-text-editor-desktop";
    editor.style.left = `${Math.max(8, position.x)}px`;
    editor.style.top = `${Math.max(8, position.y)}px`;

    const textarea = document.createElement("textarea");
    textarea.className = "desktop-textarea";
    textarea.setAttribute("aria-label", "Editar texto do elemento");
    textarea.maxLength = 500;
    textarea.value = markdownToPlainText(initialText);
    editor.append(textarea);
    container.append(editor);

    const resize = (): void => {
      const maxWidth = Math.max(80, container.clientWidth - position.x - 16);
      textarea.style.whiteSpace = "pre";
      textarea.style.width = "0";
      const contentWidth = textarea.scrollWidth;
      textarea.style.whiteSpace = "pre-wrap";
      textarea.style.width = `${Math.min(maxWidth, Math.max(24, contentWidth + 12))}px`;
      textarea.style.height = "0";
      textarea.style.height = `${Math.max(26, textarea.scrollHeight)}px`;
    };

    let finished = false;
    const close = (save: boolean): void => {
      if (finished) return;
      finished = true;
      editor.remove();
      if (save) onSave(textarea.value);
    };

    textarea.addEventListener("input", resize);
    textarea.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close(false);
      } else if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        close(true);
      }
    });
    textarea.addEventListener("blur", () => close(true));

    resize();
    textarea.focus();
    textarea.setSelectionRange(textarea.value.length, textarea.value.length);
    return;
  }

  const editor = document.createElement("div");
  editor.className = "inline-text-editor";
  editor.style.left = `${Math.min(Math.max(8, position.x), Math.max(8, container.clientWidth - 320))}px`;
  editor.style.top = `${Math.min(Math.max(8, position.y), Math.max(8, container.clientHeight - 280))}px`;
  container.append(editor);

  const close = (): void => {
    app.unmount();
    editor.remove();
  };

  const app = createApp(TextEditorView, {
    initialText: markdownToPlainText(initialText),
    onCancel: close,
    onSave: (text: string) => {
      close();
      onSave(text);
    },
  });

  app.mount(editor);
}
