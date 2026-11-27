import { useSyncExternalStore } from 'react';
import { syncStore } from '../../api/pendingMatches';
import { useMatchSync } from '../../api/matchSyncContext';

/** Shows how many finished matches are still waiting for the server. */
export function PendingMatchesBanner() {
  const entries = useSyncExternalStore(syncStore.subscribe, syncStore.getSnapshot);
  const { retryAll } = useMatchSync();
  const waiting = Object.values(entries).filter((e) => e.status !== 'saved');
  if (waiting.length === 0) return null;

  const sending = waiting.some((e) => e.status === 'sending');
  const label = waiting.length === 1 ? '1 battle' : `${waiting.length} battles`;

  return (
    <div className="pending-banner" role="status">
      <span>{sending ? `Saving ${label}…` : `${label} waiting to be saved.`}</span>
      {!sending && (
        <button type="button" className="link-button" onClick={retryAll}>
          Retry now
        </button>
      )}
    </div>
  );
}
