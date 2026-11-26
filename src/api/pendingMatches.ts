import { createStore } from '../lib/store';
import { readJson, STORAGE_KEYS, writeJson } from '../lib/storage';
import type { MatchRecord } from './types';

export type SyncStatus = 'pending' | 'sending' | 'saved' | 'failed';

export interface SyncEntry {
  record: MatchRecord;
  status: SyncStatus;
  error?: string;
}

type Entries = Record<string, SyncEntry>;

/**
 * Tracks every finished match until the server confirms it.
 * Unconfirmed records are saved in localStorage *before* the request is sent,
 * so a refresh, a crash or a failed request never loses a match.
 */
function loadPersisted(): Entries {
  const records = readJson<MatchRecord[]>(STORAGE_KEYS.pendingMatches, []);
  const entries: Entries = {};
  for (const record of records) entries[record.matchId] = { record, status: 'pending' };
  return entries;
}

export const syncStore = createStore<Entries>(loadPersisted());

function persist(entries: Entries): void {
  const unconfirmed = Object.values(entries)
    .filter((e) => e.status !== 'saved')
    .map((e) => e.record);
  writeJson(STORAGE_KEYS.pendingMatches, unconfirmed);
}

export function setSyncStatus(record: MatchRecord, status: SyncStatus, error?: string): void {
  const next = { ...syncStore.getSnapshot(), [record.matchId]: { record, status, error } };
  persist(next);
  syncStore.set(next);
}

export function getSyncEntry(matchId: string): SyncEntry | undefined {
  return syncStore.getSnapshot()[matchId];
}

export function unconfirmedEntries(): SyncEntry[] {
  return Object.values(syncStore.getSnapshot()).filter((e) => e.status === 'pending' || e.status === 'failed');
}

export function clearSyncStore(): void {
  persist({});
  syncStore.set({});
}
