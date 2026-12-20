import type { AuthData } from "../models/domain";

export const authStorageKey = "sherlock-notes-auth";
export const myCasesStorageKey = "sherlock-notes-my-cases";

export function getAuth(): AuthData | null {
  const stored = localStorage.getItem(authStorageKey);
  return stored ? JSON.parse(stored) as AuthData : null;
}

export function saveAuth(auth: AuthData): void {
  localStorage.setItem(authStorageKey, JSON.stringify(auth));
  if (auth.player.role === "master") {
    const cases = getMyCases();
    const filtered = cases.filter((item) => item.session.id !== auth.session.id);
    localStorage.setItem(myCasesStorageKey, JSON.stringify([auth, ...filtered]));
  }
}

export function getMyCases(): AuthData[] {
  const stored = localStorage.getItem(myCasesStorageKey);
  if (!stored) return [];

  try {
    return JSON.parse(stored) as AuthData[];
  } catch {
    localStorage.removeItem(myCasesStorageKey);
    return [];
  }
}

export function removeMyCase(sessionId: string): void {
  const filtered = getMyCases().filter((item) => item.session.id !== sessionId);
  localStorage.setItem(myCasesStorageKey, JSON.stringify(filtered));
}

export function clearAuth(): void {
  localStorage.removeItem(authStorageKey);
}
