import type { AuthData } from "../models/domain";
import { apiRequest } from "../services/api";
import { saveAuth } from "../services/auth";

export function renderEntry(app: HTMLElement, onAuthenticated: () => void, error = ""): void {
  app.innerHTML = `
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
    const data = new FormData(event.currentTarget as HTMLFormElement);
    try {
      const auth = await apiRequest<AuthData>("/api/sessions", {
        method: "POST",
        body: JSON.stringify({ name: data.get("name"), master_name: data.get("master_name"), master_password: data.get("master_password") }),
      });
      saveAuth(auth);
      onAuthenticated();
    } catch (caught) {
      renderEntry(app, onAuthenticated, caught instanceof Error ? caught.message : "Falha ao criar a sessão");
    }
  });

  document.querySelector<HTMLFormElement>("#join-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget as HTMLFormElement);
    try {
      const auth = await apiRequest<AuthData>("/api/sessions/join", {
        method: "POST",
        body: JSON.stringify({ access_code: data.get("access_code"), display_name: data.get("display_name"), password: data.get("password") }),
      });
      saveAuth(auth);
      onAuthenticated();
    } catch (caught) {
      renderEntry(app, onAuthenticated, caught instanceof Error ? caught.message : "Falha ao entrar na sessão");
    }
  });
}
