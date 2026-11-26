import { keepPreviousData, QueryClient, useQuery } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { fetchHistory, fetchRanking } from './client';
import type { MatchConfigSnapshot } from './types';

/** 4xx errors will not fix themselves, so they are not retried. */
function shouldRetry(failureCount: number, error: unknown): boolean {
  const status = isAxiosError(error) ? error.response?.status : undefined;
  if (status !== undefined && status >= 400 && status < 500) return false;
  return failureCount < 2;
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: shouldRetry,
        retryDelay: (attempt) => Math.min(500 * 2 ** attempt, 3000),
        staleTime: 15_000,
        refetchOnWindowFocus: true,
      },
      mutations: { retry: 0 },
    },
  });
}

export const queryKeys = {
  rankingAll: ['ranking'] as const,
  ranking: (config: MatchConfigSnapshot, page: number) =>
    ['ranking', config.sessionSeconds, config.spawnIntervalSeconds, page] as const,
  historyAll: ['history'] as const,
  history: (playerId: string, page: number) => ['history', playerId, page] as const,
};

/**
 * Every page has its own query key, so a late answer for page 1 can never
 * replace what is shown for page 2. The AbortSignal also cancels requests
 * that are no longer needed.
 */
export function useRanking(config: MatchConfigSnapshot, page: number) {
  return useQuery({
    queryKey: queryKeys.ranking(config, page),
    queryFn: ({ signal }) => fetchRanking(page, config, signal),
    placeholderData: keepPreviousData,
    refetchOnMount: 'always',
  });
}

export function useHistory(playerId: string, page: number) {
  return useQuery({
    queryKey: queryKeys.history(playerId, page),
    queryFn: ({ signal }) => fetchHistory(playerId, page, signal),
    placeholderData: keepPreviousData,
    refetchOnMount: 'always',
  });
}

export function errorMessage(error: unknown): string {
  if (isAxiosError(error)) {
    if (error.code === 'ECONNABORTED') return 'The server took too long to answer.';
    if (!error.response) return 'Could not reach the server. Check your connection.';
    const message = (error.response.data as { message?: string } | undefined)?.message;
    return message ? `${message} (HTTP ${error.response.status}).` : `Request failed (HTTP ${error.response.status}).`;
  }
  return 'Something went wrong.';
}
