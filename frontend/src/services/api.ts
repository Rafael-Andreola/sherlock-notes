export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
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
