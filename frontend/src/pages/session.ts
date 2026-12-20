import type { AuthData, Player } from "../models/domain";
import { apiRequest } from "../services/api";
import { clearAuth } from "../services/auth";
import { initializeBoard } from "../board/board";

export async function renderSession(app: HTMLElement, auth: AuthData, onLoggedOut: () => void): Promise<void> {
  let players: Player[] = [];

  if (auth.player.role === "master") {
    try {
      players = await apiRequest<Player[]>(`/api/sessions/${auth.session.id}/players`, {
        headers: { Authorization: `Bearer ${auth.token}` },
      });
    } catch {
      clearAuth();
      onLoggedOut();
      return;
    }
  }

  const escapeHtml = (value: string): string => value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");

  const playerRows = players.map((player) => `
    <li>
      <div>
        <strong>${escapeHtml(player.display_name)}</strong>
        <span>${player.role === "master" ? "Mestre" : "Jogador"}</span>
      </div>
      ${player.role === "player" ? `<button type="button" class="remove-player-button" data-player-id="${player.id}" aria-label="Remover ${escapeHtml(player.display_name)}">Remover</button>` : ""}
    </li>
  `).join("");

  app.innerHTML = `
    <main class="dashboard">
      <header class="topbar">
        <div class="topbar-title">
          <button type="button" id="session-menu-button" class="session-selector" aria-expanded="false" aria-controls="session-menu">
            <span class="eyebrow">${auth.player.role === "master" ? "Mestre · Sessão" : "Jogador · Sessão"}</span>
            <strong id="session-name-label">${escapeHtml(auth.session.name)}</strong>
            <span class="selector-chevron" aria-hidden="true">⌄</span>
          </button>
        </div>
        <div class="topbar-actions">
          ${auth.session.access_code ? `<button type="button" class="access-code-button" id="copy-access-code" title="Copiar código">${auth.session.access_code}</button>` : ""}
          ${auth.player.role === "master" ? `<button id="close-button" class="quiet-button">Encerrar</button>` : ""}
          <button id="logout-button" class="secondary-button">Sair</button>
        </div>

        <div id="session-menu" class="session-menu" role="dialog" aria-label="Administrar sessão" hidden>
          ${auth.player.role === "master" ? `
            <form id="rename-session-form" class="session-name-form">
              <label for="session-name-input">Nome da sessão</label>
              <div class="session-name-row">
                <input id="session-name-input" name="name" value="${escapeHtml(auth.session.name)}" maxlength="120" required>
                <button type="submit" class="primary-button">Salvar</button>
              </div>
            </form>
          ` : ""}
          <div class="participant-heading">
            <p class="eyebrow">Participantes</p>
            <span id="participant-count">${players.length}</span>
          </div>
          <ul id="participant-list" class="participant-list">
            ${playerRows || '<li><span>Nenhum participante além deste usuário.</span></li>'}
          </ul>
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
          <button type="button" id="tool-menu-button" class="board-add-button" aria-label="Adicionar objeto" title="Adicionar objeto" aria-expanded="false" aria-controls="tool-menu">
            <span aria-hidden="true">+</span>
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

  const sessionMenuButton = document.querySelector<HTMLButtonElement>("#session-menu-button");
  const sessionMenu = document.querySelector<HTMLDivElement>("#session-menu");

  sessionMenuButton?.addEventListener("click", () => {
    if (!sessionMenu) return;
    const willOpen = sessionMenu.hidden;
    sessionMenu.hidden = !willOpen;
    sessionMenuButton.setAttribute("aria-expanded", String(willOpen));
  });

  document.addEventListener("click", (event) => {
    if (!sessionMenu || sessionMenu.hidden) return;
    const target = event.target as HTMLElement;
    if (!sessionMenu.contains(target) && !sessionMenuButton?.contains(target)) {
      sessionMenu.hidden = true;
      sessionMenuButton?.setAttribute("aria-expanded", "false");
    }
  });

  document.querySelector("#copy-access-code")?.addEventListener("click", async () => {
    if (!auth.session.access_code) return;
    await navigator.clipboard.writeText(auth.session.access_code);
    window.alert("Código copiado.");
  });

  document.querySelector("#logout-button")?.addEventListener("click", () => {
    clearAuth();
    onLoggedOut();
  });

  document.querySelector("#rename-session-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const name = new FormData(form).get("name")?.toString().trim();
    if (!name) return;

    try {
      const updated = await apiRequest<AuthData["session"]>(`/api/sessions/${auth.session.id}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${auth.token}` },
        body: JSON.stringify({ name }),
      });
      auth.session.name = updated.name;
      const nameLabel = document.querySelector("#session-name-label");
      if (nameLabel) nameLabel.textContent = updated.name;
      window.alert("Nome da sessão atualizado.");
    } catch (caught) {
      window.alert(caught instanceof Error ? caught.message : "Falha ao renomear a sessão");
    }
  });

  document.querySelectorAll<HTMLButtonElement>(".remove-player-button").forEach((button) => {
    button.addEventListener("click", async () => {
      const playerId = button.dataset.playerId;
      if (!playerId) return;
      if (!window.confirm("Remover este participante da sessão?")) return;

      try {
        await apiRequest<void>(`/api/sessions/${auth.session.id}/players/${playerId}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${auth.token}` },
        });
        button.closest("li")?.remove();
        const count = document.querySelector("#participant-count");
        if (count) count.textContent = String(document.querySelectorAll("#participant-list li").length);
      } catch (caught) {
        window.alert(caught instanceof Error ? caught.message : "Falha ao remover participante");
      }
    });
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
