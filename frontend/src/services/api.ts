import { BACKEND_MESSAGES } from "./backend-messages";
import { t } from "./i18n";
async function send(path: string, options: RequestInit): Promise<Response> {
  let response: Response;

  try {
    response = await fetch(path, {
      ...options,
      headers: { "Content-Type": "application/json", ...options.headers },
    });
  } catch {
    throw new Error(t("errors.offline"));
  }

  if (!response.ok) {
    const text = await response.text();
    let detail = t("errors.notDone");
    try {
      const body = JSON.parse(text) as { detail?: string | unknown };
      if (typeof body.detail === "string") detail = body.detail in BACKEND_MESSAGES ? t(BACKEND_MESSAGES[body.detail]) : body.detail;
    } catch {
      detail = text.trim().startsWith("<!doctype")
        ? t("errors.badServer")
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
    throw new Error(t("errors.notJson"));
  }
}
