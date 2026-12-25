import type Konva from "konva";
import { createApp } from "vue";
import TextEditorView from "../views/TextEditorView.vue";
import { markdownToPlainText } from "../services/markdown";

/** How the text looks on the canvas, so the editor can sit exactly over it. */
export interface CanvasTextStyle {
  /** Absolute transform of the node, which carries zoom and rotation. */
  transform: number[];
  offset: { x: number; y: number };
  fontSize: number;
  lineHeight: number;
  fontFamily: string;
  color: string;
  bold?: boolean;
  italic?: boolean;
  /** Set when the canvas wraps the text at this width. */
  width?: number;
  /** Hidden while editing, otherwise the text shows twice. */
  node?: Konva.Node;
}

export function openTextEditor(
  initialText: string,
  position: { x: number; y: number },
  onSave: (text: string) => void,
  targetContainer?: HTMLElement | null,
  canvasStyle?: CanvasTextStyle,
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

    if (canvasStyle) {
      const { transform, offset, width } = canvasStyle;
      Object.assign(editor.style, {
        left: "0",
        top: "0",
        overflow: "visible",
        transformOrigin: "0 0",
        transform: `matrix(${transform.join(",")}) translate(${offset.x}px, ${offset.y}px)`,
      });
      Object.assign(textarea.style, {
        fontFamily: canvasStyle.fontFamily,
        fontSize: `${canvasStyle.fontSize}px`,
        lineHeight: String(canvasStyle.lineHeight),
        fontWeight: canvasStyle.bold ? "bold" : "normal",
        fontStyle: canvasStyle.italic ? "italic" : "normal",
        color: canvasStyle.color,
        caretColor: canvasStyle.color,
      });
      if (width) textarea.style.width = `${width}px`;
    }
    const opacity = canvasStyle?.node?.opacity() ?? 1;
    canvasStyle?.node?.opacity(0);
    canvasStyle?.node?.getLayer()?.batchDraw();

    const resize = (): void => {
      if (canvasStyle) {
        if (!canvasStyle.width) {
          textarea.style.whiteSpace = "pre";
          textarea.style.width = "0";
          textarea.style.width = `${Math.max(24, textarea.scrollWidth + 12)}px`;
        }
        textarea.style.height = "0";
        textarea.style.height = `${Math.max(26, textarea.scrollHeight)}px`;
        return;
      }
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
      canvasStyle?.node?.opacity(opacity);
      canvasStyle?.node?.getLayer()?.batchDraw();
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
    textarea.focus({ preventScroll: true });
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
