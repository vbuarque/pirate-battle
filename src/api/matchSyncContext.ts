import { createContext, useContext } from "react";
import type { MatchRecord } from "./types";

export interface MatchSync {
  /** Saves the record locally and sends it. Safe to call many times. */
  submit: (record: MatchRecord) => void;
  /** Sends every record that is still unconfirmed. */
  retryAll: () => void;
}

export const MatchSyncContext = createContext<MatchSync | null>(null);

export function useMatchSync(): MatchSync {
  const context = useContext(MatchSyncContext);
  if (!context)
    throw new Error("useMatchSync must be used inside MatchSyncProvider");
  return context;
}
