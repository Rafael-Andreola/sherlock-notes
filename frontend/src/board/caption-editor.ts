import { t } from "../services/i18n";
import Konva from "konva";
import { layoutPhoto, type PhotoElement, type PhotoStyle } from "./photo";

/**
 * Edits a photo caption where it is drawn. A transparent text field sits exactly over the caption, with
 * the same font, color, zoom and rotation, while the photo is laid out again as the text grows.
 */
export function openCaptionEditor(options: {
  group: Konva.Group;
  element: PhotoElement;
  style: PhotoStyle;
  container: HTMLElement;
  /** Called only when the text changed. Must update the element before returning. */
  onSave: (caption: string) => void;
}): void {
  const { group, element, style, container, onSave } = options;
  const stage = group.getStage();
  if (!stage) return;
  const initial = String(element.content.caption ?? "");

  const textarea = document.createElement("textarea");
  textarea.className = "photo-caption-editor";
  textarea.setAttribute("aria-label", t("Editar legenda"));
  textarea.maxLength = 500;
  textarea.value = initial;
  container.append(textarea);

  function layout(): void {
    layoutPhoto(group, element, style);
    group.getLayer()?.find<Konva.Transformer>("Transformer").forEach((transformer) => transformer.forceUpdate());
    group.getLayer()?.batchDraw();
  }

  function place(): void {
    const text = group.findOne<Konva.Text>(".caption");
    if (!text || !stage) return;
    const stageBox = stage.container().getBoundingClientRect();
    const box = container.getBoundingClientRect();
    const [a, b, c, d, e, f] = text.getAbsoluteTransform().getMatrix();
    Object.assign(textarea.style, {
      width: `${text.width()}px`,
      height: `${text.height()}px`,
      fontFamily: text.fontFamily(),
      fontSize: `${text.fontSize()}px`,
      lineHeight: String(text.lineHeight()),
      color: String(text.fill()),
      caretColor: String(text.fill()),
      transform: `matrix(${a}, ${b}, ${c}, ${d}, ${e + stageBox.x - box.x}, ${f + stageBox.y - box.y})`,
    });
  }

  function update(): void {
    group.setAttr("captionDraft", textarea.value);
    layout();
    place();
  }

  let finished = false;
  function close(save: boolean): void {
    if (finished) return;
    finished = true;
    stage?.off(".captionEditor");
    window.removeEventListener("pointerdown", closeFromOutside, true);
    textarea.remove();
    group.setAttr("captionDraft", undefined);
    const caption = textarea.value.trim();
    if (save && caption !== initial) onSave(caption);
    if (group.getLayer()) layout();
  }

  // Saves before the click reaches the board, whatever it lands on.
  function closeFromOutside(event: PointerEvent): void {
    if (event.target !== textarea) close(true);
  }

  window.addEventListener("pointerdown", closeFromOutside, true);
  textarea.addEventListener("input", update);
  textarea.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    if (event.key === "Escape" || (event.key === "Enter" && !event.shiftKey)) {
      event.preventDefault();
      close(event.key === "Enter");
    }
  });
  textarea.addEventListener("blur", () => close(true));
  // Zoom and pan keep the field over the caption.
  stage.on("xChange.captionEditor yChange.captionEditor scaleXChange.captionEditor scaleYChange.captionEditor", place);

  update();
  const hidden = textarea.getBoundingClientRect().bottom - container.getBoundingClientRect().bottom + 12;
  if (hidden > 0) stage.y(stage.y() - hidden);
  textarea.focus({ preventScroll: true });
  textarea.setSelectionRange(initial.length, initial.length);
}
