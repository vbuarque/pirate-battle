import { useQueryClient } from '@tanstack/react-query';
import { useId, useRef, useState } from 'react';
import { clearSyncStore } from '../../api/pendingMatches';
import { useMatchSync } from '../../api/matchSyncContext';
import { removeKey, STORAGE_KEYS } from '../../lib/storage';
import { db } from '../../mocks/db';
import { getScenario, SCENARIOS, setScenario, type ScenarioId } from '../../mocks/scenarios';
import { GameButton } from '../components/Button';
import { useFocusTrap } from '../components/useFocusTrap';

/** Debug dialog to pick a simulated network condition and reset the mock data. */
export function NetworkPanel({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const { retryAll } = useMatchSync();
  const [scenario, setLocalScenario] = useState<ScenarioId>(getScenario());
  const [message, setMessage] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useFocusTrap(ref, true);

  const apply = (id: ScenarioId) => {
    setLocalScenario(id);
    setScenario(id);
    setMessage(`Scenario set to "${id}".`);
    // Fresh data under the new conditions, and a new chance for pending records.
    void queryClient.invalidateQueries();
    retryAll();
  };

  const reset = () => {
    db.reset();
    clearSyncStore();
    removeKey(STORAGE_KEYS.lastResult);
    setScenario('normal');
    setLocalScenario('normal');
    queryClient.clear();
    setMessage('Mock data, pending records and scenario were reset.');
  };

  return (
    <div className="dialog-backdrop" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div className="dialog panel panel--normal" role="dialog" aria-modal="true" aria-labelledby={titleId} ref={ref}>
        <h2 className="panel__title" id={titleId}>
          Network scenarios
        </h2>
        <label className="field-label" htmlFor="scenario-select">
          Simulated API condition
        </label>
        <select
          id="scenario-select"
          className="select"
          value={scenario}
          onChange={(e) => apply(e.target.value as ScenarioId)}
        >
          {Object.entries(SCENARIOS).map(([id, description]) => (
            <option key={id} value={id}>
              {description}
            </option>
          ))}
        </select>
        <p className="status-text" role="status">
          {message}
        </p>
        <div className="stack">
          <GameButton variant="secondary" size="small" onClick={reset}>
            Reset mock data
          </GameButton>
          <GameButton size="small" onClick={onClose}>
            Close
          </GameButton>
        </div>
      </div>
    </div>
  );
}
