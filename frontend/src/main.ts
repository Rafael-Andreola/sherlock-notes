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
        <div>
          <p class="eyebrow">${auth.player.role === "master" ? "Painel do mestre" : "Jogador conectado"}</p>
          <h1>${auth.session.name}</h1>
        </div>
        <button id="logout-button" class="secondary-button">Sair</button>
      </header>

      <section class="session-grid">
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
        <div class="board-toolbar" aria-label="Ferramentas do quadro">
          <button type="button" data-tool="select">Selecionar</button>
          <button type="button" data-tool="text">Texto</button>
          <button type="button" data-tool="rect">Retângulo</button>
          <button type="button" data-tool="circle">Círculo</button>
          <button type="button" data-tool="arrow">Seta</button>
          <button type="button" data-tool="drawing">Desenho</button>
          <button type="button" data-tool="pan">Mover quadro</button>
          <button type="button" id="delete-element" class="danger-button">Excluir</button>
        </div>
        <div id="board-stage" class="board-stage" aria-label="Quadro de investigação"></div>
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
    height: 620,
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

  const headers = { Authorization: `Bearer ${auth.token}` };

  function selectNode(node: Konva.Node): void {
    if (activeTool !== "select") return;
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
      node.scaleX(1);
      node.scaleY(1);
      void persistElement(element);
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

  document.querySelectorAll<HTMLButtonElement>("[data-tool]").forEach((button) => {
    button.addEventListener("click", () => {
      activeTool = button.dataset.tool ?? "select";
      stage.draggable(activeTool === "pan");
      transformer.nodes([]);
      selectedNode = null;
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
    if (activeTool === "select" && event.target === stage) {
      transformer.nodes([]);
      selectedNode = null;
      layer.draw();
      return;
    }

    const position = stage.getPointerPosition();
    if (!position || activeTool === "pan" || activeTool === "select") return;

    if (activeTool === "text") {
      const text = window.prompt("Texto da nota", "Nova nota");
      if (text) {
        void createElement({ type: "text", x: position.x, y: position.y, width: 160, height: 40, content: { text, fontSize: 18 } });
      }
    } else if (activeTool === "drawing") {
      drawingLine = new Konva.Line({
        points: [position.x, position.y],
        stroke: "#1d2520",
        strokeWidth: 3,
        lineCap: "round",
        lineJoin: "round",
      });
      layer.add(drawingLine);
    }
  });

  stage.on("mousemove touchmove", () => {
    if (!drawingLine) return;
    const position = stage.getPointerPosition();
    if (!position) return;
    drawingLine.points(drawingLine.points().concat([position.x, position.y]));
    layer.batchDraw();
  });

  stage.on("mouseup touchend", () => {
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
    if (activeTool !== "select") return;
    const position = stage.getPointerPosition();
    if (!position) return;

    if (event.target instanceof Konva.Text) {
      const elementId = event.target.name();
      const element = renderedElements.get(elementId);
      if (!element) return;
      const text = window.prompt("Editar texto", String(element.content.text ?? ""));
      if (text === null) return;
      element.content = { ...element.content, text };
      event.target.text(text);
      void persistElement(element);
      layer.draw();
    }
  });

  stage.on("click tap", () => {
    if (activeTool === "rect" || activeTool === "circle" || activeTool === "arrow") {
      const position = stage.getPointerPosition();
      if (!position) return;
      void createElement({
        type: activeTool === "arrow" ? "arrow" : "shape",
        x: position.x,
        y: position.y,
        width: activeTool === "arrow" ? 160 : 120,
        height: activeTool === "arrow" ? 80 : 100,
        content: { shape: activeTool },
      });
    }
  });

  window.addEventListener("resize", () => {
    stage.width(stageContainer.clientWidth);
  });

  layer.draw();
}

void renderSession();
