import Konva from "konva";
import "./styles.css";

interface Session {
  id: string;
  name: string;
  status: string;
  access_code?: string;
}

interface Player {
  id: string;
  display_name: string;
  role: "master" | "player";
  last_seen_at: string | null;
}

interface AuthData {
  token: string;
  expires_at: string;
  session: Session;
  player: Player;
}

interface BoardElement {
  id: string;
  board_id: string;
  evidence_id: string | null;
  type: "text" | "image" | "document" | "arrow" | "shape" | "drawing";
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  z_index: number;
  content: Record<string, unknown>;
  version: number;
  created_by: string;
  created_at: string;
  updated_at: string;
}

interface Board {
  id: string;
  session_id: string;
  name: string;
  elements: BoardElement[];
}

const app = document.querySelector<HTMLDivElement>("#app");

if (!app) {
  throw new Error("Elemento raiz da aplicação não encontrado.");
}

const storageKey = "sherlock-notes-auth";

function getAuth(): AuthData | null {
  const stored = localStorage.getItem(storageKey);
  return stored ? JSON.parse(stored) as AuthData : null;
}

function saveAuth(auth: AuthData): void {
  localStorage.setItem(storageKey, JSON.stringify(auth));
}

function openTextEditor(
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

  const maxLeft = Math.max(8, container.clientWidth - 276);
  const maxTop = Math.max(8, container.clientHeight - 150);
  editor.style.left = `${Math.min(Math.max(8, position.x), maxLeft)}px`;
  editor.style.top = `${Math.min(Math.max(8, position.y), maxTop)}px`;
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
    const text = textarea?.value ?? "";
    close();
    onSave(text);
  });
  textarea?.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close();
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      close();
      onSave(textarea.value);
    }
  });
}

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
  });

  if (!response.ok) {
    const body = await response.json().catch(() => ({ detail: "Operação não realizada" })) as { detail?: string };
    throw new Error(body.detail ?? "Operação não realizada");
  }

  if (response.status === 204) return undefined as T;
  return await response.json() as T;
}

function renderEntry(error = ""): void {
  app!.innerHTML = `
    <main class="shell">
      <section class="entry-layout">
        <header class="brand-block">
          <p class="eyebrow">Servidor local</p>
          <h1>sherlock-notes</h1>
          <p>Organização compartilhada para investigação.</p>
        </header>

        <div class="entry-actions">
          <section class="panel">
            <h2>Criar sessão</h2>
            <form id="create-form">
              <label>Nome da sessão<input name="name" required maxlength="100" /></label>
              <label>Nome do mestre<input name="master_name" required maxlength="50" /></label>
              <label>Senha do mestre<input name="master_password" type="password" required minlength="6" /></label>
              <button type="submit">Criar como mestre</button>
            </form>
          </section>

          <section class="panel">
            <h2>Entrar em sessão</h2>
            <form id="join-form">
              <label>Código de acesso<input name="access_code" required maxlength="12" /></label>
              <label>Seu nome<input name="display_name" required maxlength="50" /></label>
              <label>Sua senha<input name="password" type="password" required minlength="6" /></label>
              <button type="submit">Entrar</button>
            </form>
          </section>
        </div>
        ${error ? `<p class="error" role="alert">${error}</p>` : ""}
      </section>
    </main>
  `;

  document.querySelector<HTMLFormElement>("#create-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const data = new FormData(form);

    try {
      const auth = await apiRequest<AuthData>("/api/sessions", {
        method: "POST",
        body: JSON.stringify({
          name: data.get("name"),
          master_name: data.get("master_name"),
          master_password: data.get("master_password"),
        }),
      });
      saveAuth(auth);
      renderSession();
    } catch (caught) {
      renderEntry(caught instanceof Error ? caught.message : "Falha ao criar a sessão");
    }
  });

  document.querySelector<HTMLFormElement>("#join-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const data = new FormData(form);

    try {
      const auth = await apiRequest<AuthData>("/api/sessions/join", {
        method: "POST",
        body: JSON.stringify({
          access_code: data.get("access_code"),
          display_name: data.get("display_name"),
          password: data.get("password"),
        }),
      });
      saveAuth(auth);
      renderSession();
    } catch (caught) {
      renderEntry(caught instanceof Error ? caught.message : "Falha ao entrar na sessão");
    }
  });
}

async function renderSession(): Promise<void> {
  const auth = getAuth();
  if (!auth) {
    renderEntry();
    return;
  }

  let players: Player[] = [];
  if (auth.player.role === "master") {
    try {
      players = await apiRequest<Player[]>(`/api/sessions/${auth.session.id}/players`, {
        headers: { Authorization: `Bearer ${auth.token}` },
      });
    } catch {
      localStorage.removeItem(storageKey);
      renderEntry("Sessão encerrada ou acesso expirado");
      return;
    }
  }

  app!.innerHTML = `
    <main class="dashboard">
      <header class="topbar">
        <div class="topbar-title">
          <p class="eyebrow">${auth.player.role === "master" ? "Mestre" : "Jogador"}</p>
          <h1>${auth.session.name}</h1>
        </div>
        <div class="topbar-actions">
          ${auth.session.access_code ? `<span class="access-code">Código ${auth.session.access_code}</span>` : ""}
          ${auth.player.role === "master" ? `<button id="close-button" class="quiet-button">Encerrar</button>` : ""}
          <button id="logout-button" class="secondary-button">Sair</button>
        </div>
      </header>

      <section class="session-grid" hidden>
        <article class="panel">
          <p class="eyebrow">Participante</p>
          <h2>${auth.player.display_name}</h2>
          <p>Papel: ${auth.player.role === "master" ? "Mestre" : "Jogador"}</p>
          ${auth.session.access_code ? `<p>Código de acesso: <strong>${auth.session.access_code}</strong></p>` : ""}
        </article>

        ${auth.player.role === "master" ? `
          <article class="panel">
            <p class="eyebrow">Participantes</p>
            <h2>${players.length}</h2>
            <ul class="participant-list">
              ${players.map((player) => `<li><strong>${player.display_name}</strong><span>${player.role === "master" ? "Mestre" : "Jogador"}</span></li>`).join("")}
            </ul>
          </article>
          <article class="panel">
            <p class="eyebrow">Sessão</p>
            <h2>${auth.session.status === "active" ? "Ativa" : "Encerrada"}</h2>
            <button id="close-button" class="danger-button">Encerrar sessão</button>
          </article>
        ` : ""}
      </section>

      <section class="board-section">
        <div class="board-heading">
          <div>
            <p class="eyebrow">Quadro compartilhado</p>
            <h2>Investigação em andamento</h2>
          </div>
          <button type="button" id="delete-element" class="icon-action" aria-label="Excluir elemento selecionado">Excluir</button>
        </div>
        <div class="board-canvas-wrap">
          <div id="board-stage" class="board-stage" aria-label="Quadro de investigação"></div>
          <button type="button" id="tool-menu-button" class="board-add-button" aria-expanded="false" aria-controls="tool-menu">
            <span aria-hidden="true">+</span>
            <span>Adicionar</span>
          </button>
          <div id="tool-menu" class="tool-menu" role="menu" hidden>
            <button type="button" role="menuitem" data-tool="select"><span class="tool-symbol">S</span><span>Selecionar</span></button>
            <button type="button" role="menuitem" data-tool="text"><span class="tool-symbol">T</span><span>Texto</span></button>
            <button type="button" role="menuitem" data-tool="rect"><span class="tool-symbol">▭</span><span>Caixa</span></button>
            <button type="button" role="menuitem" data-tool="circle"><span class="tool-symbol">○</span><span>Círculo</span></button>
            <button type="button" role="menuitem" data-tool="arrow"><span class="tool-symbol">→</span><span>Seta</span></button>
            <button type="button" role="menuitem" data-tool="drawing"><span class="tool-symbol">~</span><span>Desenho livre</span></button>
            <button type="button" role="menuitem" data-tool="pan"><span class="tool-symbol">P</span><span>Mover quadro</span></button>
          </div>
        </div>
      </section>
    </main>
  `;

  void initializeBoard(auth);

  document.querySelector("#logout-button")?.addEventListener("click", () => {
    localStorage.removeItem(storageKey);
    renderEntry();
  });

  document.querySelector("#close-button")?.addEventListener("click", async () => {
    if (!window.confirm("Encerrar a sessão atual?")) return;

    try {
      await apiRequest(`/api/sessions/${auth.session.id}/close`, {
        method: "POST",
        headers: { Authorization: `Bearer ${auth.token}` },
      });
      localStorage.removeItem(storageKey);
      renderEntry("Sessão encerrada com sucesso");
    } catch (caught) {
      window.alert(caught instanceof Error ? caught.message : "Falha ao encerrar a sessão");
    }
  });
}

async function initializeBoard(auth: AuthData): Promise<void> {
  const stageContainer = document.querySelector<HTMLDivElement>("#board-stage");
  if (!stageContainer) return;

  const board = await apiRequest<Board>(`/api/board?session_id=${auth.session.id}`, {
    headers: { Authorization: `Bearer ${auth.token}` },
  }).catch(() => null);

  if (!board) {
    stageContainer.textContent = "Não foi possível carregar o quadro.";
    return;
  }

  const stage = new Konva.Stage({
    container: stageContainer,
    width: stageContainer.clientWidth,
    height: stageContainer.clientHeight,
    draggable: false,
  });
  const layer = new Konva.Layer();
  stage.add(layer);

  const transformer = new Konva.Transformer({
    rotateEnabled: true,
    keepRatio: false,
    enabledAnchors: ["top-left", "top-right", "bottom-left", "bottom-right"],
  });
  layer.add(transformer);

  let activeTool = "select";
  let selectedNode: Konva.Node | null = null;
  let drawingLine: Konva.Line | null = null;
  let panStart: { screenX: number; screenY: number; stageX: number; stageY: number } | null = null;

  const headers = { Authorization: `Bearer ${auth.token}` };

  function getCanvasPosition(): { x: number; y: number } | null {
    const position = stage.getRelativePointerPosition();
    return position ? { x: position.x, y: position.y } : null;
  }

  function selectNode(node: Konva.Node): void {
    selectedNode = node;
    transformer.nodes([node]);
    layer.draw();
  }

  async function persistElement(element: BoardElement): Promise<void> {
    await apiRequest<BoardElement>(
      `/api/board/elements/${element.id}?session_id=${auth.session.id}`,
      {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          version: element.version,
          x: element.x,
          y: element.y,
          width: element.width,
          height: element.height,
          rotation: element.rotation,
          z_index: element.z_index,
          evidence_id: element.evidence_id,
          content: element.content,
        }),
      },
    ).then((updated) => {
      element.version = updated.version;
      element.updated_at = updated.updated_at;
    }).catch((error) => {
      window.alert(error instanceof Error ? error.message : "Conflito ao salvar elemento");
    });
  }

  function renderElement(element: BoardElement): Konva.Node {
    let node: Konva.Shape;

    if (element.type === "text") {
      node = new Konva.Text({
        text: String(element.content.text ?? "Texto"),
        width: element.width,
        height: element.height,
        wrap: "word",
        padding: 8,
        fontSize: Number(element.content.fontSize ?? 18),
        fill: "#1d2520",
      });
    } else if (element.type === "arrow") {
      node = new Konva.Arrow({
        points: [0, 0, element.width, element.height],
        pointerLength: 12,
        pointerWidth: 12,
        fill: "#9d3328",
        stroke: "#9d3328",
        strokeWidth: 3,
      });
    } else if (element.type === "drawing") {
      const points = Array.isArray(element.content.points)
        ? element.content.points as number[]
        : [];
      node = new Konva.Line({
        points,
        stroke: "#1d2520",
        strokeWidth: 3,
        lineCap: "round",
        lineJoin: "round",
      });
    } else if (element.type === "shape" && element.content.shape === "circle") {
      node = new Konva.Circle({
        radius: Math.max(12, element.width / 2),
        fill: "rgba(157,51,40,0.12)",
        stroke: "#9d3328",
        strokeWidth: 3,
      });
    } else {
      node = new Konva.Rect({
        width: element.width,
        height: element.height,
        fill: "rgba(223,228,220,0.65)",
        stroke: "#1d2520",
        strokeWidth: 2,
      });
    }

    node.setAttrs({
      x: element.x,
      y: element.y,
      rotation: element.rotation,
      draggable: true,
      name: element.id,
    });

    node.on("click tap", () => selectNode(node));
    node.on("dragend", () => {
      element.x = node.x();
      element.y = node.y();
      void persistElement(element);
    });
    node.on("transformend", () => {
      const scaleX = node.scaleX();
      const scaleY = node.scaleY();
      element.x = node.x();
      element.y = node.y();
      element.rotation = node.rotation();
      element.width = Math.max(1, element.width * scaleX);
      element.height = Math.max(1, element.height * scaleY);

      if (node instanceof Konva.Text) {
        node.width(element.width);
        node.height(element.height);
      } else if (node instanceof Konva.Arrow) {
        node.points([0, 0, element.width, element.height]);
      } else if (node instanceof Konva.Circle) {
        node.radius(Math.max(12, Math.max(element.width, element.height) / 2));
      } else if (node instanceof Konva.Line) {
        const points = node.points();
        node.points(points.map((value, index) => index % 2 === 0 ? value * scaleX : value * scaleY));
      } else if (node instanceof Konva.Rect) {
        node.width(element.width);
        node.height(element.height);
      }

      node.scaleX(1);
      node.scaleY(1);
      void persistElement(element);
      layer.draw();
    });

    layer.add(node);
    return node;
  }

  const renderedElements = new Map<string, BoardElement>();
  board.elements.forEach((element) => {
    renderedElements.set(element.id, element);
    renderElement(element);
  });

  async function createElement(payload: {
    type: BoardElement["type"];
    x: number;
    y: number;
    width: number;
    height: number;
    content: Record<string, unknown>;
  }): Promise<void> {
    const element = await apiRequest<BoardElement>(
      `/api/board/elements?session_id=${auth.session.id}`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          type: payload.type,
          x: payload.x,
          y: payload.y,
          width: payload.width,
          height: payload.height,
          rotation: 0,
          z_index: renderedElements.size,
          content: payload.content,
        }),
      },
    );
    renderedElements.set(element.id, element);
    renderElement(element);
    layer.draw();
  }

  const toolMenuButton = document.querySelector<HTMLButtonElement>("#tool-menu-button");
  const toolMenu = document.querySelector<HTMLDivElement>("#tool-menu");

  toolMenuButton?.addEventListener("click", () => {
    if (!toolMenu) return;
    const willOpen = toolMenu.hidden;
    toolMenu.hidden = !willOpen;
    toolMenuButton.setAttribute("aria-expanded", String(willOpen));
  });

  document.querySelectorAll<HTMLButtonElement>("[data-tool]").forEach((button) => {
    button.addEventListener("click", () => {
      activeTool = button.dataset.tool ?? "select";
      stage.draggable(activeTool === "pan");
      transformer.nodes([]);
      selectedNode = null;
      if (toolMenu) toolMenu.hidden = true;
      toolMenuButton?.setAttribute("aria-expanded", "false");
      document.querySelectorAll<HTMLElement>(".tool-menu [data-tool]").forEach((item) => {
        item.classList.toggle("is-active", item === button);
      });
      layer.draw();
    });
  });

  stage.on("wheel", (event) => {
    event.evt.preventDefault();
    const oldScale = stage.scaleX();
    const pointer = stage.getPointerPosition();
    if (!pointer) return;
    const scaleBy = 1.08;
    const newScale = event.evt.deltaY > 0 ? oldScale / scaleBy : oldScale * scaleBy;
    const mousePointTo = {
      x: (pointer.x - stage.x()) / oldScale,
      y: (pointer.y - stage.y()) / oldScale,
    };
    stage.scale({ x: newScale, y: newScale });
    stage.position({
      x: pointer.x - mousePointTo.x * newScale,
      y: pointer.y - mousePointTo.y * newScale,
    });
    stage.batchDraw();
  });

  stage.on("mousedown touchstart", (event) => {
    if (event.target !== stage) return;

    transformer.nodes([]);
    selectedNode = null;

    if (activeTool === "drawing") {
      const position = getCanvasPosition();
      if (!position) return;
      drawingLine = new Konva.Line({
        points: [position.x, position.y],
        stroke: "#1d2520",
        strokeWidth: 3,
        lineCap: "round",
        lineJoin: "round",
      });
      layer.add(drawingLine);
      return;
    }

    const screenPosition = stage.getPointerPosition();
    if (!screenPosition) return;
    panStart = {
      screenX: screenPosition.x,
      screenY: screenPosition.y,
      stageX: stage.x(),
      stageY: stage.y(),
    };
    stageContainer.classList.add("is-panning");
  });

  stage.on("mousemove touchmove", () => {
    if (drawingLine) {
      const position = getCanvasPosition();
      if (!position) return;
      drawingLine.points(drawingLine.points().concat([position.x, position.y]));
      layer.batchDraw();
      return;
    }

    if (!panStart) return;
    const position = stage.getPointerPosition();
    if (!position) return;
    stage.position({
      x: panStart.stageX + position.x - panStart.screenX,
      y: panStart.stageY + position.y - panStart.screenY,
    });
    stage.batchDraw();
  });

  stage.on("mouseup touchend", () => {
    panStart = null;
    stageContainer.classList.remove("is-panning");

    if (!drawingLine) return;
    const points = drawingLine.points();
    const xs = points.filter((_, index) => index % 2 === 0);
    const ys = points.filter((_, index) => index % 2 === 1);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const width = Math.max(1, Math.max(...xs) - minX);
    const height = Math.max(1, Math.max(...ys) - minY);
    drawingLine.destroy();
    drawingLine = null;
    void createElement({
      type: "drawing",
      x: minX,
      y: minY,
      width,
      height,
      content: { points },
    });
  });

  document.querySelector("#delete-element")?.addEventListener("click", async () => {
    if (!selectedNode) return;
    const elementId = selectedNode.name();
    await apiRequest<void>(`/api/board/elements/${elementId}?session_id=${auth.session.id}`, {
      method: "DELETE",
      headers,
    }).catch((error) => window.alert(error instanceof Error ? error.message : "Falha ao excluir"));
    selectedNode.destroy();
    transformer.nodes([]);
    selectedNode = null;
    renderedElements.delete(elementId);
    layer.draw();
  });

  stage.on("dblclick dbltap", (event) => {
    if (event.target === stage) {
      const position = getCanvasPosition();
      const screenPosition = stage.getPointerPosition();
      if (!position || !screenPosition || activeTool === "select" || activeTool === "pan") return;

      if (activeTool === "text") {
        openTextEditor("", screenPosition, (text) => {
          if (!text.trim()) return;
          void createElement({
            type: "text",
            x: position.x,
            y: position.y,
            width: 220,
            height: 72,
            content: { text: text.trim(), fontSize: 18 },
          });
        });
        return;
      }

      if (activeTool === "rect" || activeTool === "circle" || activeTool === "arrow") {
        void createElement({
          type: activeTool === "arrow" ? "arrow" : "shape",
          x: position.x,
          y: position.y,
          width: activeTool === "arrow" ? 160 : 120,
          height: activeTool === "arrow" ? 80 : 100,
          content: { shape: activeTool },
        });
      }
      return;
    }

    if (activeTool !== "select") return;

    if (event.target instanceof Konva.Text) {
      const elementId = event.target.name();
      const element = renderedElements.get(elementId);
      if (!element) return;
      const pointer = stage.getPointerPosition();
      if (!pointer) return;
      openTextEditor(String(element.content.text ?? ""), pointer, (text) => {
        if (!text.trim()) return;
        element.content = { ...element.content, text: text.trim() };
        if (event.target instanceof Konva.Text) {
          event.target.text(text.trim());
        }
        void persistElement(element);
        layer.draw();
      });
    }
  });

  window.addEventListener("resize", () => {
    stage.width(stageContainer.clientWidth);
    stage.height(stageContainer.clientHeight);
  });

  layer.draw();
}

void renderSession();
