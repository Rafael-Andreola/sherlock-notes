import "./styles.css";
import { getAuth } from "./services/auth";
import { renderEntry } from "./pages/entry";
import { renderSession } from "./pages/session";

const app = document.querySelector<HTMLDivElement>("#app");

if (!app) {
  throw new Error("Elemento raiz da aplicação não encontrado.");
}

function start(): void {
  const auth = getAuth();
  if (!auth) {
    renderEntry(app as HTMLElement, start);
    return;
  }

  void renderSession(app as HTMLElement, auth, () => renderEntry(app as HTMLElement, start));
}

start();
