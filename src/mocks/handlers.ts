import { delay, http, HttpResponse } from 'msw';
import { API_BASE_URL, REQUEST_TIMEOUT_MS } from '../api/client';
import type { MatchRecord, Page, RankingEntry, RegisterMatchResponse } from '../api/types';
import { createRng } from '../game/rng';
import { db } from './db';
import { buildFixtures } from './fixtures';
import { getScenario, type ScenarioId } from './scenarios';

const api = (path: string) => `${API_BASE_URL}${path}`;

/** Fixed seed: the "random" latency is the same on every run. */
const latencyRng = createRng(42);
const isTest = () => new URLSearchParams(window.location.search).has('test');

async function simulateLatency(scenario: ScenarioId, page = 1): Promise<void> {
  switch (scenario) {
    case 'slow':
      return delay(3000);
    case 'variable-latency':
      return delay(isTest() ? (page % 2 === 1 ? 1500 : 100) : 100 + Math.round(latencyRng() * 2900));
    case 'out-of-order':
      // Page 1 answers last, so a quick page change makes it arrive late.
      return delay(page === 1 ? 2500 : 200);
    case 'timeout':
      return delay('infinite');
    default:
      return delay(isTest() ? 30 : 150 + Math.round(latencyRng() * 300));
  }
}

/** Returns an error response when the scenario says this request should fail. */
function failure(scenario: ScenarioId, resource: 'ranking' | 'history' | 'register') {
  if (scenario === 'network-error') return HttpResponse.error();
  if (scenario === 'server-error') return HttpResponse.json({ message: 'Internal server error' }, { status: 500 });
  if (scenario === 'client-error') {
    return resource === 'register'
      ? HttpResponse.json({ message: 'The match record was rejected' }, { status: 422 })
      : HttpResponse.json({ message: 'Bad request' }, { status: 400 });
  }
  if (scenario === 'ranking-error' && resource === 'ranking') {
    return HttpResponse.json({ message: 'Ranking is unavailable' }, { status: 503 });
  }
  if (scenario === 'history-error' && resource === 'history') {
    return HttpResponse.json({ message: 'Match history is unavailable' }, { status: 500 });
  }
  if (scenario === 'register-offline' && resource === 'register') return HttpResponse.error();
  return null;
}

function paginate<T>(items: T[], page: number, pageSize: number): Page<T> {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    page: safePage,
    pageSize,
    totalItems: items.length,
    totalPages,
  };
}

function allRecords(scenario: ScenarioId): MatchRecord[] {
  if (scenario === 'empty') return [];
  return [...buildFixtures(scenario === 'many-pages'), ...db.all()];
}

/**
 * Ranking order: higher score first. Ties are broken by shorter duration,
 * then earlier date, then matchId, so the order is always the same.
 */
export function compareForRanking(a: MatchRecord, b: MatchRecord): number {
  return (
    b.score - a.score ||
    a.durationSeconds - b.durationSeconds ||
    a.playedAt.localeCompare(b.playedAt) ||
    a.matchId.localeCompare(b.matchId)
  );
}

function readPaging(url: URL) {
  return {
    page: Number(url.searchParams.get('page') ?? 1),
    pageSize: Math.min(50, Number(url.searchParams.get('pageSize') ?? 5)),
  };
}

function isValidRecord(body: unknown, matchId: string): body is MatchRecord {
  if (typeof body !== 'object' || body === null) return false;
  const r = body as Partial<MatchRecord>;
  return (
    r.matchId === matchId &&
    typeof r.playerId === 'string' &&
    typeof r.score === 'number' &&
    r.score >= 0 &&
    typeof r.durationSeconds === 'number' &&
    (r.endReason === 'time_up' || r.endReason === 'destroyed') &&
    typeof r.config?.sessionSeconds === 'number' &&
    typeof r.config?.spawnIntervalSeconds === 'number'
  );
}

export const handlers = [
  http.get(api('/ranking'), async ({ request }) => {
    const scenario = getScenario();
    const url = new URL(request.url);
    const { page, pageSize } = readPaging(url);
    await simulateLatency(scenario, page);
    const failed = failure(scenario, 'ranking');
    if (failed) return failed;

    const sessionSeconds = Number(url.searchParams.get('sessionSeconds'));
    const spawnIntervalSeconds = Number(url.searchParams.get('spawnIntervalSeconds'));
    const sorted = allRecords(scenario)
      .filter(
        (r) => r.config.sessionSeconds === sessionSeconds && r.config.spawnIntervalSeconds === spawnIntervalSeconds,
      )
      .sort(compareForRanking);
    const ranked: RankingEntry[] = sorted.map((r, i) => ({ ...r, rank: i + 1 }));
    return HttpResponse.json(paginate(ranked, page, pageSize));
  }),

  http.get(api('/players/:playerId/matches'), async ({ request, params }) => {
    const scenario = getScenario();
    const { page, pageSize } = readPaging(new URL(request.url));
    await simulateLatency(scenario, page);
    const failed = failure(scenario, 'history');
    if (failed) return failed;

    const history = allRecords(scenario)
      .filter((r) => r.playerId === params.playerId)
      .sort((a, b) => b.playedAt.localeCompare(a.playedAt) || a.matchId.localeCompare(b.matchId));
    return HttpResponse.json(paginate(history, page, pageSize));
  }),

  // PUT to /matches/:matchId is idempotent: the same id never creates two records.
  http.put(api('/matches/:matchId'), async ({ request, params }) => {
    const scenario = getScenario();
    const matchId = String(params.matchId);
    const body: unknown = await request.json();

    if (scenario !== 'register-timeout') await simulateLatency(scenario);
    const failed = failure(scenario, 'register');
    if (failed) return failed;

    if (!isValidRecord(body, matchId)) {
      return HttpResponse.json({ message: 'Invalid match record' }, { status: 422 });
    }

    const existing = db.find(matchId);
    if (existing) {
      return HttpResponse.json<RegisterMatchResponse>({ record: existing, created: false }, { status: 200 });
    }

    db.insert(body);
    if (scenario === 'register-timeout') {
      // The record is saved, but the answer arrives after the client gave up.
      await delay(REQUEST_TIMEOUT_MS + 2000);
    }
    return HttpResponse.json<RegisterMatchResponse>({ record: body, created: true }, { status: 201 });
  }),
];
