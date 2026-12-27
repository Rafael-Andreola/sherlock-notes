import { language, t } from "../services/i18n";
import Konva from "konva";
import { createApp, h, shallowRef, type App, watch } from "vue";
import ObjectContextToolbar from "../components/ObjectContextToolbar.vue";
import type { BoardElement, ObjectAction } from "../models/domain";
import { isPinOrString, tiedByStrings } from "./pins";
import { searchElements, textsPointingTo, type SearchRequest } from "./search";
import { textPrefs } from "./text-prefs";
import { reshape, type ShapeKind } from "./shape-prefs";
import ObjectMenu from "../components/ObjectMenu.vue";
import { type BoardContext, cloneElement } from "./context";

/** The tool menu, the selection bar and the context menu of the objects. */
export function createMenus(board: BoardContext) {
  const { stage, stageContainer, layer, signal, elements: renderedElements } = board;

  const toolMenuButton = document.querySelector<HTMLButtonElement>("#tool-menu-button");

  const toolMenu = document.querySelector<HTMLDivElement>("#tool-menu");

  const objectContextMenu = document.querySelector<HTMLDivElement>("#object-context-menu");

  const selectionBar = document.querySelector<HTMLDivElement>("#selection-bar");

  let objectContextApp: App<Element> | null = null;

  // One app updated in place, so a click on the bar is not lost when the element is drawn again.
  const barState = shallowRef<{ element: BoardElement; ids: string[]; mixed: string[]; dark: boolean } | null>(null);

  // The names that mentions read on the canvas are translated too.
  const stopFollowingLanguage = watch(language, () => board.store.refreshMentions());

  const barApp = createApp({
    render: () => {
      const state = barState.value;
      if (!state) return null;
      const many = state.ids.length > 1;
      return h(ObjectContextToolbar, {
        key: state.ids.join(),
        element: state.element,
        dark: state.dark,
        many,
        mixed: state.mixed,
        canReshape: true,
        canCopyId: !many,
        onProperty: changeProperty,
        onAction: (action: ObjectAction) => {
          const element = renderedElements.get(state.element.id);
          if (!element) return;
          if (many && action === "delete") void board.store.deleteElements(state.ids);
          else runAction(element, action);
        },
      });
    },
  });

  if (selectionBar) barApp.mount(selectionBar);

  /** The properties of one element, or of several texts at once, take the place of the tool options. */
  function showSelectionBar(ids: ReadonlySet<string>): void {
    if (!selectionBar) return;
    const chosen = [...ids].flatMap((id) => renderedElements.get(id) ?? []);
    // Pins and strings caught along with the texts do not count.
    const texts = chosen.filter((element) => element.type === "text");
    const several = texts.length > 1 && chosen.every((element) => element.type === "text" || isPinOrString(element));
    const targets = several ? texts : chosen.length === 1 ? chosen : [];
    const [first] = targets;
    if (!first) barState.value = null;
    else {
      // A copy, because elements are changed in place and the bar must notice.
      const element = { ...first, content: { ...first.content } };
      const defaults: Record<string, unknown> = { fontFamily: "", fontSize: 18 };
      const mixed = Object.keys(defaults).filter((property) =>
        targets.some((item) => (item.content[property] ?? defaults[property]) !== (first.content[property] ?? defaults[property])));
      if (several) {
        // A toggle shows as on only when every text has it, so one click makes them all alike.
        element.content.bold = targets.every((item) => item.content.bold === true);
        element.content.italic = targets.every((item) => item.content.italic === true);
      }
      barState.value = { element, ids: targets.map(({ id }) => id), mixed, dark: board.darkTheme };
    }
    selectionBar.hidden = !first;
  }

  function changeProperty(property: string, value: string | number | boolean): void {
    if (property === "fontFamily") textPrefs.fontFamily = String(value);
    // Listed first: drawing an element again refreshes the bar.
    const targets = (barState.value?.ids ?? []).flatMap((id) => renderedElements.get(id) ?? []);
    targets.forEach((element) => {
      const before = cloneElement(element);
      if (property === "shape") Object.assign(element, reshape(element, value as ShapeKind));
      else element.content = { ...element.content, [property]: value };
      board.store.rerenderObjectElement(element, before);
    });
  }

  async function copyId(element: BoardElement): Promise<void> {
    await navigator.clipboard.writeText(`#${element.id}`);
    window.dispatchEvent(new CustomEvent("app-feedback", { detail: t("object.idCopied") }));
  }

  window.addEventListener("board-search", (event) => {
    const request = (event as CustomEvent<SearchRequest>).detail;
    request.results = searchElements(renderedElements.values(), request.query, board.store.mentionName);
  }, { signal });

  function runAction(element: BoardElement, action: ObjectAction): void {
    closeObjectContextMenu();
    if (action === "edit-caption") board.editing.editCaption(element);
    else if (action === "edit-label") void board.editing.editLabel(element);
    else if (action === "edit-text") board.editing.editText(element);
    else if (action === "edit-title") board.editing.editFrameTitle(element);
    else if (action === "edit-string-text") void board.editing.editStringText(element);
    else if (action === "copy-id") void copyId(element);
    else if (action === "to-front" || action === "to-back") board.store.moveInStack([element.id], action === "to-front");
    else if (action === "duplicate") {
      void board.store.createElement({
        type: element.type,
        x: element.x + 24,
        y: element.y + 24,
        width: element.width,
        height: element.height,
        content: { ...cloneElement(element).content },
      });
    } else void board.store.deleteElements([element.id]);
  }

  function closeObjectContextMenu(): void {
    if (!objectContextMenu) return;
    objectContextApp?.unmount();
    objectContextApp = null;
    objectContextMenu.replaceChildren();
    objectContextMenu.hidden = true;
  }

  function openObjectContextMenu(element: BoardElement, clientX: number, clientY: number): void {
    if (!objectContextMenu) return;
    board.store.select(element.id);

    objectContextMenu.hidden = false;
    objectContextApp?.unmount();
    const tied = tiedByStrings(renderedElements.values(), element.id);
    objectContextApp = createApp(ObjectMenu, {
      element,
      tied: tied?.flatMap((id) => {
        const text = board.store.mentionName(id);
        return text ? [{ id, text }] : [];
      }) ?? null,
      backlinks: textsPointingTo(renderedElements.values(), element.id, board.store.mentionName),
      onAction: (action: ObjectAction) => runAction(element, action),
      onLocate: (id: string) => {
        closeObjectContextMenu();
        board.view.goToElement(id);
      },
    });
    objectContextApp.mount(objectContextMenu);

    const menuWidth = objectContextMenu.offsetWidth || 180;
    const menuHeight = objectContextMenu.offsetHeight || 160;
    const parentRect = stageContainer?.parentElement?.getBoundingClientRect();
    const viewportLeft = parentRect?.left ?? 0;
    const viewportTop = parentRect?.top ?? 0;
    const parentWidth = parentRect?.width ?? window.innerWidth;
    const parentHeight = parentRect?.height ?? window.innerHeight;
    const left = Math.max(8, Math.min(clientX - viewportLeft, parentWidth - menuWidth - 8));
    const top = Math.max(8, Math.min(clientY - viewportTop, parentHeight - menuHeight - 8));
    objectContextMenu.style.left = `${left}px`;
    objectContextMenu.style.top = `${top}px`;
  }

  toolMenuButton?.addEventListener("click", () => {
    if (!toolMenu) return;
    const willOpen = toolMenu.hidden;
    toolMenu.hidden = !willOpen;
    toolMenu.classList.remove("is-context-menu");
    toolMenu.removeAttribute("style");
    toolMenuButton.setAttribute("aria-expanded", String(willOpen));
  });

  stageContainer.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    if (objectContextMenu && !objectContextMenu.hidden) return;
    if (!toolMenu) return;

    const menuWidth = 232;
    const menuHeight = 9 * 44 + 12;
    const left = Math.max(8, Math.min(event.clientX, window.innerWidth - menuWidth - 8));
    const top = Math.max(8, Math.min(event.clientY - menuHeight / 2, window.innerHeight - menuHeight - 8));

    toolMenu.hidden = false;
    toolMenu.classList.add("is-context-menu");
    toolMenu.style.left = `${left}px`;
    toolMenu.style.bottom = "auto";
    toolMenu.style.top = `${top}px`;
    toolMenuButton?.setAttribute("aria-expanded", "true");
  });

  stageContainer.addEventListener("pointerdown", (event) => {
    if (event.button === 2) return;
    if (objectContextMenu && !objectContextMenu.hidden
      && event.target instanceof Node
      && !objectContextMenu.contains(event.target)) {
      closeObjectContextMenu();
    }
    if (!toolMenu || toolMenu.hidden) return;
    if (!(event.target instanceof HTMLElement) || !toolMenu.contains(event.target)) {
      toolMenu.hidden = true;
      toolMenu.classList.remove("is-context-menu");
      toolMenu.removeAttribute("style");
      toolMenuButton?.setAttribute("aria-expanded", "false");
    }
  });

  document.querySelectorAll<HTMLButtonElement>("[data-tool]").forEach((button) => {
    button.addEventListener("click", () => {
      board.activeTool = button.dataset.tool ?? "select";
      stage.draggable(board.activeTool === "pan");
      board.pins.setTool(board.activeTool);
      board.store.select(null);
      closeObjectContextMenu();
      if (toolMenu) toolMenu.hidden = true;
      toolMenuButton?.setAttribute("aria-expanded", "false");
      document.querySelectorAll<HTMLElement>("[data-tool]").forEach((item) => {
        item.classList.toggle("is-active", item.dataset.tool === board.activeTool);
      });
      layer.draw();
    });
  });

  stage.on("contextmenu", (event) => {
    event.evt.preventDefault();
    event.cancelBubble = true;
    const pointer = stage.getPointerPosition();
    if (!pointer) return;

    const target = event.target !== stage
      ? event.target.findAncestor((ancestor: Konva.Node) => Boolean(ancestor.name()), true) ?? event.target
      : stage;
    if (target === stage) return;

    const elementId = target.name();
    const element = renderedElements.get(elementId);
    if (!element) return;

    openObjectContextMenu(element, event.evt.clientX, event.evt.clientY);
  });

  function dispose(): void {
    barApp.unmount();
    stopFollowingLanguage();
  }

  return { toolMenu, toolMenuButton, objectContextMenu, showSelectionBar, openObjectContextMenu, closeObjectContextMenu, dispose };
}
