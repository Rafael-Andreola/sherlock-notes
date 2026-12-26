import { t } from "../services/i18n";
import type Konva from "konva";
import { createApp } from "vue";
import TextEditorView from "../views/TextEditorView.vue";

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

/** Controls that change the look of the text being typed, so using them does not end the edit. */
const STYLE_CONTROLS = ".text-tool-bar";

export interface TextEditorHandle {
  /** Applies a new look to the text being typed. */
  restyle(style: Partial<CanvasTextStyle>): void;
}

export function openTextEditor(
  initialText: string,
  position: { x: number; y: number },
  onSave: (text: string) => void,
  targetContainer?: HTMLElement | null,
  canvasStyle?: CanvasTextStyle,
  onClose?: () => void,
): TextEditorHandle | void {
  document.querySelector(".inline-text-editor")?.remove();
  const isDesktop = window.matchMedia("(pointer: fine) and (min-width: 761px)").matches;

  const container = targetContainer ?? document.querySelector<HTMLDivElement>("#board-stage")?.parentElement;
  if (!container) return;

  if (isDesktop) {
    const editor = document.createElement("div");
    editor.className = "inline-text-editor inline-text-editor-desktop";
    editor.classList.toggle("is-editing", initialText !== "");
    editor.style.left = `${Math.max(8, position.x)}px`;
    editor.style.top = `${Math.max(8, position.y)}px`;

    const textarea = document.createElement("textarea");
    textarea.className = "desktop-textarea";
    textarea.setAttribute("aria-label", t("Editar texto do elemento"));
    textarea.maxLength = 500;
    textarea.value = initialText;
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
      applyStyle(canvasStyle);
      if (width) textarea.style.width = `${width}px`;
    }
    function applyStyle(style: CanvasTextStyle): void {
      Object.assign(textarea.style, {
        fontFamily: style.fontFamily,
        fontSize: `${style.fontSize}px`,
        lineHeight: String(style.lineHeight),
        fontWeight: style.bold ? "bold" : "normal",
        fontStyle: style.italic ? "italic" : "normal",
        color: style.color,
        caretColor: style.color,
        maxHeight: "none",
      });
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
      document.removeEventListener("pointerdown", closeOutside, true);
      document.removeEventListener("change", refocus, true);
      editor.remove();
      canvasStyle?.node?.opacity(opacity);
      canvasStyle?.node?.getLayer()?.batchDraw();
      if (save) onSave(textarea.value);
      onClose?.();
    };

    const inStyleControls = (target: EventTarget | null): boolean => target instanceof Element && Boolean(target.closest(STYLE_CONTROLS));
    // Once a style control holds the focus, the textarea no longer reports clicks elsewhere.
    function closeOutside(event: Event): void {
      if (!editor.contains(event.target as Node) && !inStyleControls(event.target)) close(true);
    }
    // Back to typing after picking a font or a color.
    function refocus(event: Event): void {
      if (inStyleControls(event.target)) textarea.focus({ preventScroll: true });
    }
    document.addEventListener("pointerdown", closeOutside, true);
    document.addEventListener("change", refocus, true);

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
    textarea.addEventListener("blur", (event) => {
      if (!inStyleControls(event.relatedTarget)) close(true);
    });

    resize();
    textarea.focus({ preventScroll: true });
    textarea.setSelectionRange(textarea.value.length, textarea.value.length);
    return {
      restyle(style) {
        if (finished || !canvasStyle) return;
        applyStyle(Object.assign(canvasStyle, style));
        resize();
      },
    };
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
    initialText,
    onCancel: close,
    onSave: (text: string) => {
      close();
      onSave(text);
    },
  });

  app.mount(editor);
}
