import { readJson, STORAGE_KEYS, writeJson } from "../lib/storage";

export const SCENARIOS = {
  normal: "Normal: small latency, everything works",
  empty: "Empty: ranking and history have no entries",
  "many-pages": "Many pages: extra fixture players",
  slow: "Slow: every response takes about 3 seconds",
  "variable-latency":
    "Variabel latency: 0.1 to 3 s, responses can arrive out of order",
  "out-of-order": "Out of order: page 1 answers last",
  timeout: "Timeout: requests never answer",
  "network-error": "Network error on every request",
  "server-error": "HTTP 500 on every request",
  "client-error": "HTTP 400 on reads, HTTP 422 on register",
  "ranking-error": "Only the ranking fails (HTTP 503)",
  "history-error": "Only the match history fails (HTTP 500)",
  "register-timeout": "Register saves the match but the first answer times out",
  "register-offline": "Register is offline until you switch scenario",
} as const;

export type ScenarioId = keyof typeof SCENARIOS;

export function isScenario(value: string | null): value is ScenarioId {
  return value !== null && value in SCENARIOS;
}

export function getScenario(): ScenarioId {
  const saved = readJson<string | null>(STORAGE_KEYS.scenario, null);
  return isScenario(saved) ? saved : "normal";
}

export function setScenario(id: ScenarioId): void {
  writeJson(STORAGE_KEYS.scenario, id);
}

export function applyScenarioFromUrl(): void {
  const fromUrl = new URLSearchParams(window.location.search).get("Scenario");
  if (isScenario(fromUrl)) setScenario(fromUrl);
}
