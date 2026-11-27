import type { MatchRecord } from '../api/types';

const NAMES = [
  'Captain Flint',
  'Red Sparrow',
  'Storm Rider',
  'Sea Wolf',
  'Anne Bonny',
  'Black Tide',
  'Iron Hook',
  'Salty Pete',
  'Grace Malley',
  'Calico Rae',
];

/** Deterministic fake players, so ranking tests always see the same data. */
function fixture(i: number, sessionSeconds: number, spawnIntervalSeconds: number): MatchRecord {
  const name = NAMES[i % NAMES.length]!;
  const score = 6 + ((i * 7) % 31);
  const destroyed = i % 4 === 3;
  return {
    matchId: `fixture-${sessionSeconds}-${spawnIntervalSeconds}-${i}`,
    playerId: `fixture-player-${i % NAMES.length}`,
    playerName: name,
    playedAt: new Date(Date.UTC(2026, 10, 1 + (i % 20), 12 + (i % 9), (i * 13) % 60)).toISOString(),
    score,
    durationSeconds: destroyed ? Math.round(sessionSeconds * 0.7) : sessionSeconds,
    endReason: destroyed ? 'destroyed' : 'time_up',
    config: { sessionSeconds, spawnIntervalSeconds },
  };
}

export function buildFixtures(extra: boolean): MatchRecord[] {
  const records: MatchRecord[] = [];
  for (let i = 0; i < 8; i++) records.push(fixture(i, 120, 3));
  for (let i = 0; i < 3; i++) records.push(fixture(i + 20, 60, 3));
  for (let i = 0; i < 3; i++) records.push(fixture(i + 40, 180, 3));
  if (extra) for (let i = 0; i < 40; i++) records.push(fixture(i + 100, 120, 3));
  return records;
}
