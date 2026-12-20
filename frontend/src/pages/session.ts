import type { AuthData } from "../models/domain";
import { apiRequest } from "../services/api";
import { clearAuth } from "../services/auth";
import { initializeBoard } from "../board/board";

export async function renderSession(app: HTMLElement, auth: AuthData, onLoggedOut: () => void): Promise<void> {
  if (auth.player.role === "master") {
    try {
      await apiRequest<unknown[]>(`/api/sessions/${auth.session.id}/players`, {
        headers: { Authorization: `Bearer ${auth.token}` },
      });
    } catch {
      clearAuth();
      onLoggedOut();
      return;
    }
  }

  app.innerHTML = `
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
            <span aria-hidden="true">+</span><span>Adicionar</span>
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
    clearAuth();
    onLoggedOut();
  });

  document.querySelector("#close-button")?.addEventListener("click", async () => {
    if (!window.confirm("Encerrar a sessão atual?")) return;
    try {
      await apiRequest(`/api/sessions/${auth.session.id}/close`, {
        method: "POST",
        headers: { Authorization: `Bearer ${auth.token}` },
      });
      clearAuth();
      onLoggedOut();
    } catch (caught) {
      window.alert(caught instanceof Error ? caught.message : "Falha ao encerrar a sessão");
    }
  });
}
