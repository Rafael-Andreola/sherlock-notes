import { t } from "./i18n";
async function send(path: string, options: RequestInit): Promise<Response> {
  let response: Response;

  try {
    response = await fetch(path, {
      ...options,
      headers: { "Content-Type": "application/json", ...options.headers },
    });
  } catch {
    throw new Error(t("Servidor local indisponível. Reinicie o aplicativo ou o backend."));
  }

  if (!response.ok) {
    const text = await response.text();
    let detail = t("Operação não realizada");
    try {
      const body = JSON.parse(text) as { detail?: string | unknown };
      // The backend answers in Portuguese.
      detail = typeof body.detail === "string" ? t(body.detail) : detail;
    } catch {
      detail = text.trim().startsWith("<!doctype")
        ? t("Servidor indisponível ou resposta inválida. Reinicie o backend.")
        : detail;
    }
    throw new Error(detail);
  }
  return response;
}

/** For answers that are files rather than JSON. */
export async function apiBlob(path: string): Promise<Blob> {
  return (await send(path, {})).blob();
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await send(path, options);

  if (response.status === 204) return undefined as T;
  const text = await response.text();
  if (!text) return undefined as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(t("Resposta inválida do servidor: JSON esperado."));
  }
}
