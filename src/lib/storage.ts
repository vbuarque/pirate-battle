/**
 * localStorage can throw (private mode, blocked storage), so every access
 * goes through these helpers and falls back to a default value.
 */
export function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: the game keeps working without persistence.
  }
}

export function removeKey(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export const STORAGE_KEYS = {
  options: 'pirate-battle:options',
  lastResult: 'pirate-battle:last-result',
  pendingMatches: 'pirate-battle:pending-matches',
  player: 'pirate-battle:player',
  scenario: 'pirate-battle:network-scenario',
  mockDb: 'pirate-battle:mock-db',
} as const;