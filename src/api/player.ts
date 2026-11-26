import { readJson, STORAGE_KEYS, writeJson } from '../lib/storage';

export interface LocalPlayer {
  id: string;
  name: string;
}

/** The local player gets a random id on the first visit, kept in localStorage. */
export function getLocalPlayer(): LocalPlayer {
  const saved = readJson<LocalPlayer | null>(STORAGE_KEYS.player, null);
  if (saved?.id) return saved;
  const player: LocalPlayer = { id: crypto.randomUUID(), name: 'You' };
  writeJson(STORAGE_KEYS.player, player);
  return player;
}
