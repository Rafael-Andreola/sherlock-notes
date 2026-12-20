export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  let response: Response;

  try {
    response = await fetch(path, {
      ...options,
      headers: { "Content-Type": "application/json", ...options.headers },
    });
  } catch {
    throw new Error("Servidor local indisponível. Reinicie o aplicativo ou o backend.");
  }

  if (!response.ok) {
    const body = await response.json().catch(() => ({ detail: "Operação não realizada" })) as { detail?: string };
    throw new Error(body.detail ?? "Operação não realizada");
  }

  if (response.status === 204) return undefined as T;
  return await response.json() as T;
}
