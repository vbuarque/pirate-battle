import { useSyncExternalStore } from 'react';
import { syncStore } from '../../api/pendingMatches';
import { useMatchSync } from '../../api/matchSyncContext';
import type { MatchRecord } from '../../api/types';
import { formatDuration, formatEndReason } from '../../lib/preferences';
import { GameButton } from '../components/Button';
import { Panel } from '../components/Panel';

interface ResultScreenProps {
  result: MatchRecord;
  onPlayAgain: () => void;
  onMainMenu: () => void;
}

export function ResultScreen({ result, onPlayAgain, onMainMenu }: ResultScreenProps) {
  const entries = useSyncExternalStore(syncStore.subscribe, syncStore.getSnapshot);
  const { submit } = useMatchSync();
  const entry = entries[result.matchId];
  // After a refresh, a confirmed record is no longer tracked: it is saved.
  const status = entry?.status ?? 'saved';

  const statusText = {
    pending: 'Waiting to save your battle…',
    sending: 'Saving your battle…',
    saved: 'Battle saved to the ranking and your history.',
    failed: `Not saved yet. ${entry?.error ?? ''} Your battle is kept on this device.`,
  }[status];

  return (
    <Panel title={result.endReason === 'time_up' ? 'Battle complete' : 'Your ship sank'} titleId="result-title">
      <p className="result-score">
        <span className="result-score__value" data-testid="result-score">
          {result.score}
        </span>
        <span className="result-score__label">points</span>
      </p>
      <dl className="result-details">
        <dt>Time played</dt>
        <dd data-testid="result-duration">{formatDuration(result.durationSeconds)}</dd>
        <dt>Reason</dt>
        <dd data-testid="result-reason">{formatEndReason(result.endReason)}</dd>
      </dl>

      <p className={`record-status record-status--${status}`} role="status" data-testid="record-status" data-status={status}>
        {statusText}
      </p>
      {status === 'failed' && (
        <button type="button" className="link-button" onClick={() => submit(result)}>
          Try saving again
        </button>
      )}

      <div className="stack">
        <GameButton onClick={onPlayAgain}>Play Again</GameButton>
        <GameButton variant="secondary" onClick={onMainMenu}>
          Main Menu
        </GameButton>
      </div>
    </Panel>
  );
}
