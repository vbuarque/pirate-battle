import type { MatchRecord } from '../api/types';
import { DEFAULT_OPTIONS, validateOptions, type PlayerOptions } from '../game/config';
import { readJson, STORAGE_KEYS, writeJson } from './storage';

export function loadOptions(): PlayerOptions {
  const saved = readJson<PlayerOptions>(STORAGE_KEYS.options, DEFAULT_OPTIONS);
  const merged = { ...DEFAULT_OPTIONS, ...saved };
  // Ignore broken or out-of-range values (for example, edited by hand).
  return Object.keys(validateOptions(merged)).length === 0 ? merged : DEFAULT_OPTIONS;
}

export function saveOptions(options: PlayerOptions): void {
  writeJson(STORAGE_KEYS.options, options);
}

export function loadLastResult(): MatchRecord | null {
  return readJson<MatchRecord | null>(STORAGE_KEYS.lastResult, null);
}

export function saveLastResult(record: MatchRecord): void {
  writeJson(STORAGE_KEYS.lastResult, record);
}

export function formatDuration(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.floor(totalSeconds % 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatEndReason(reason: MatchRecord['endReason']): string {
  return reason === 'time_up' ? 'Time up' : 'Ship destroyed';
}

export function formatPlayedAt(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Search params used by tests and demos: ?test=1&seed=123 */
export function urlFlags() {
  const params = new URLSearchParams(window.location.search);
  const seed = Number(params.get('seed'));
  return {
    testMode: params.has('test'),
    manualClock: params.has('test') && params.get('clock') === 'manual',
    invinciblePlayer: params.has('test') && params.has('invincible'),
    debug: params.has('debug'),
    seed: Number.isInteger(seed) && params.has('seed') ? seed : null,
  };
}