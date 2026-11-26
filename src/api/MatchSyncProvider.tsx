import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, type ReactNode } from "react";
import { registerMatch } from "./client";
import {
  getSyncEntry,
  setSyncStatus,
  unconfirmedEntries,
} from "./pendingMatches";
import { errorMessage, queryKeys } from "./queries";
import { MatchSyncContext } from "./matchSyncContext";
import type { MatchRecord } from "./types";

/**
 * Registers finished matches with a TanStack Query mutation.
 * Lives at the top of the app, so a request keeps going even if the player
 * starts a new match, and pending records are retried on startup and when
 * the browser comes back online.
 */
export function MatchSyncProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationKey: ["register-match"],
    mutationFn: registerMatch,
    onMutate: (record) => setSyncStatus(record, "sending"),
    onSuccess: (_response, record) => {
      setSyncStatus(record, "saved");
      // Both tabs show this match, so both caches are refreshed.
      void queryClient.invalidateQueries({ queryKey: queryKeys.rankingAll });
      void queryClient.invalidateQueries({ queryKey: queryKeys.historyAll });
    },
    onError: (error, record) =>
      setSyncStatus(record, "failed", errorMessage(error)),
  });

  const { mutate } = mutation;

  const submit = useCallback(
    (record: MatchRecord) => {
      // Repeated clicks while a request is in flight are ignored here,
      // and the server ignores repeated ids, so nothing is ever duplicated.
      const current = getSyncEntry(record.matchId);
      if (current?.status === "sending" || current?.status === "saved") return;
      setSyncStatus(record, "pending");
      mutate(record);
    },
    [mutate],
  );

  const retryAll = useCallback(() => {
    for (const entry of unconfirmedEntries()) submit(entry.record);
  }, [submit]);

  useEffect(() => {
    for (const entry of unconfirmedEntries()) submit(entry.record);
  }, [retryAll]);

  const value = useMemo(() => ({ submit, retryAll }), [submit, retryAll]);
  return (
    <MatchSyncContext.Provider value={value}>
      {children}
    </MatchSyncContext.Provider>
  );
}
