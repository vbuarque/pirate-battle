import type { MatchRecord } from '../api/types';
import { readJson, removeKey, STORAGE_KEYS, writeJson } from '../lib/storage';

/**
 * The "server database" of the mocks: confirmed matches live in localStorage,
 * so they are still there after a refresh and visible to every tab.
 */
interface MockDb {
  records: MatchRecord[];
}

function load(): MockDb {
  return readJson<MockDb>(STORAGE_KEYS.mockDb, { records: [] });
}

export const db = {
  all(): MatchRecord[] {
    return load().records;
  },
  find(matchId: string): MatchRecord | undefined {
    return load().records.find((r) => r.matchId === matchId);
  },
  insert(record: MatchRecord): void {
    const data = load();
    data.records.push(record);
    writeJson(STORAGE_KEYS.mockDb, data);
  },
  reset(): void {
    removeKey(STORAGE_KEYS.mockDb);
  },
};
