import axios from 'axios';
import type { MatchConfigSnapshot, MatchRecord, Page, RankingEntry, RegisterMatchResponse } from './types';
import { PAGE_SIZE } from './types';

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '/api';

/**
 * Requests slower than this fail with a timeout error, which the UI can retry.
 * Tests can shorten it with `?apiTimeout=1500` in the URL.
 */
const timeoutFromUrl = Number(new URLSearchParams(window.location.search).get('apiTimeout'));
export const REQUEST_TIMEOUT_MS = timeoutFromUrl > 0 ? timeoutFromUrl : 6000;

export const http = axios.create({
  baseURL: API_BASE_URL,
  timeout: REQUEST_TIMEOUT_MS,
});

export async function fetchRanking(
  page: number,
  config: MatchConfigSnapshot,
  signal?: AbortSignal,
): Promise<Page<RankingEntry>> {
  const { data } = await http.get<Page<RankingEntry>>('/ranking', {
    params: { page, pageSize: PAGE_SIZE, ...config },
    signal,
  });
  return data;
}

export async function fetchHistory(
  playerId: string,
  page: number,
  signal?: AbortSignal,
): Promise<Page<MatchRecord>> {
  const { data } = await http.get<Page<MatchRecord>>(`/players/${playerId}/matches`, {
    params: { page, pageSize: PAGE_SIZE },
    signal,
  });
  return data;
}

/** Idempotent: sending the same matchId twice returns the existing record. */
export async function registerMatch(record: MatchRecord): Promise<RegisterMatchResponse> {
  const { data } = await http.put<RegisterMatchResponse>(`/matches/${record.matchId}`, record);
  return data;
}
