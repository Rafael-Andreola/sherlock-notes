import "./styles.css";

interface HealthResponse {
  status: string;
}

interface InfoResponse {
  name: string;
  version: string;
}

const app = document.querySelector<HTMLDivElement>("#app");

if (!app) {
  throw new Error("Elemento raiz da aplicação não encontrado.");
}

app.innerHTML = `
  <main class="shell">
    <section class="status-panel" aria-live="polite">
      <p class="eyebrow">Servidor local</p>
      <h1>sherlock-notes</h1>
      <p id="status">Verificando conexão...</p>
    </section>
  </main>
`;

async function loadApplicationInfo(): Promise<void> {
  const status = document.querySelector<HTMLParagraphElement>("#status");

  try {
    const [healthResponse, infoResponse] = await Promise.all([
      fetch("/api/health"),
      fetch("/api/info"),
    ]);

    if (!healthResponse.ok || !infoResponse.ok) {
      throw new Error("O servidor retornou uma resposta inválida.");
    }

    const health = (await healthResponse.json()) as HealthResponse;
    const info = (await infoResponse.json()) as InfoResponse;

    if (status) {
      status.textContent = `${info.name} ${info.version} - ${health.status === "ok" ? "conectado" : "indisponível"}`;
    }
  } catch (error) {
    if (status) status.textContent = "Servidor indisponível";
    console.error(error);
  }
}

void loadApplicationInfo();
