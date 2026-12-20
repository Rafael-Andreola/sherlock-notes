import { markdownToPlainText } from "../services/markdown";

export function openTextEditor(
  initialText: string,
  position: { x: number; y: number },
  onSave: (text: string) => void,
): void {
  document.querySelector(".inline-text-editor")?.remove();
  const container = document.querySelector<HTMLDivElement>("#board-stage")?.parentElement;
  if (!container) return;

  const editor = document.createElement("div");
  editor.className = "inline-text-editor";
  editor.innerHTML = `
    <textarea aria-label="Texto do elemento" maxlength="500" enterkeyhint="done"></textarea>
    <div class="mobile-text-editor-actions" aria-label="Ações do texto">
      <button type="button" data-action="cancel">Cancelar</button>
      <button type="button" data-action="save" class="primary-button">Concluir</button>
    </div>
  `;

  editor.style.left = `${Math.min(Math.max(8, position.x), Math.max(8, container.clientWidth - 220))}px`;
  editor.style.top = `${Math.min(Math.max(8, position.y), Math.max(8, container.clientHeight - 72))}px`;
  container.append(editor);

  const textarea = editor.querySelector<HTMLTextAreaElement>("textarea");
  if (textarea) {
    const renderedInitialText = markdownToPlainText(initialText);
    textarea.value = renderedInitialText;
    textarea.style.textAlign = "left";
    textarea.style.direction = "ltr";
    const resizeEditor = (): void => {
      textarea.style.height = "0";
      textarea.style.height = `${Math.max(72, textarea.scrollHeight)}px`;
    };
    textarea.addEventListener("input", () => {
      const start = textarea.selectionStart;
      const before = textarea.value.slice(0, start);
      const after = textarea.value.slice(start);
      const convertedBefore = before.replace(/(^|\n)(\s*)[-*+]\s+$/g, "$1$2• ");

      if (convertedBefore !== before) {
        textarea.value = convertedBefore + after;
        textarea.setSelectionRange(convertedBefore.length, convertedBefore.length);
      }
      resizeEditor();
    });
    resizeEditor();
    textarea.focus();
    textarea.setSelectionRange(renderedInitialText.length, renderedInitialText.length);
  }

  const close = (): void => editor.remove();
  const save = (): void => {
    close();
    onSave(textarea?.value ?? "");
  };

  editor.querySelector("[data-action='cancel']")?.addEventListener("click", close);
  editor.querySelector("[data-action='save']")?.addEventListener("click", save);
  textarea?.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    }
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      save();
    }

    if (event.key === "Enter" && window.matchMedia("(max-width: 760px)").matches) {
      event.preventDefault();
      save();
    }
  });
}
