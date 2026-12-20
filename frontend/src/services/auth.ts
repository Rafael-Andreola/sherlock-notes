import type { AuthData } from "../models/domain";

export const authStorageKey = "sherlock-notes-auth";

export function getAuth(): AuthData | null {
  const stored = localStorage.getItem(authStorageKey);
  return stored ? JSON.parse(stored) as AuthData : null;
}

export function saveAuth(auth: AuthData): void {
  localStorage.setItem(authStorageKey, JSON.stringify(auth));
}

export function clearAuth(): void {
  localStorage.removeItem(authStorageKey);
}
