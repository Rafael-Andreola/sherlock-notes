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
    <textarea aria-label="Texto do elemento" maxlength="500"></textarea>
    <div class="inline-editor-actions">
      <button type="button" data-editor-action="cancel">Cancelar</button>
      <button type="button" data-editor-action="save">Adicionar</button>
    </div>
  `;

  editor.style.left = `${Math.min(Math.max(8, position.x), Math.max(8, container.clientWidth - 276))}px`;
  editor.style.top = `${Math.min(Math.max(8, position.y), Math.max(8, container.clientHeight - 150))}px`;
  container.append(editor);

  const textarea = editor.querySelector<HTMLTextAreaElement>("textarea");
  if (textarea) {
    textarea.value = initialText;
    textarea.focus();
    textarea.select();
  }

  const close = (): void => editor.remove();
  editor.querySelector("[data-editor-action='cancel']")?.addEventListener("click", close);
  editor.querySelector("[data-editor-action='save']")?.addEventListener("click", () => {
    close();
    onSave(textarea?.value ?? "");
  });
  textarea?.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close();
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      close();
      onSave(textarea.value);
    }
  });
}
