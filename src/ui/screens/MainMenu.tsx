import { useState } from 'react';
import type { MatchRecord } from '../../api/types';
import { formatDuration, formatEndReason } from '../../lib/preferences';
import { GameButton } from '../components/Button';
import { Panel } from '../components/Panel';
import { PendingMatchesBanner } from '../components/SyncStatusBadge';
import { NetworkPanel } from './NetworkPanel';

interface MainMenuProps {
  lastResult: MatchRecord | null;
  onPlay: () => void;
  onOptions: () => void;
  onLog: (tab: 'ranking' | 'history') => void;
}

export function MainMenu({ lastResult, onPlay, onOptions, onLog }: MainMenuProps) {
  const [networkOpen, setNetworkOpen] = useState(false);

  return (
    <Panel>
      <h1 className="menu-title">
        <img src={`${import.meta.env.BASE_URL}assets/png/default/ui/menu/title_pirate_battle.png`} alt="Pirate Battle" />
      </h1>
      <p className="tagline">Set sail. Take command.</p>

      <div className="stack">
        <GameButton onClick={onPlay}>Play</GameButton>
        <GameButton onClick={onOptions}>Options</GameButton>
      </div>

      <section className="controls-help" aria-labelledby="controls-title">
        <h2 id="controls-title">Controls</h2>
        <dl>
          <dt>W / ↑</dt>
          <dd>Sail forward</dd>
          <dt>A D / ← →</dt>
          <dd>Turn</dd>
          <dt>Space</dt>
          <dd>Front cannon</dd>
          <dt>Q / E</dt>
          <dd>Left / right broadside</dd>
          <dt>Esc / P</dt>
          <dd>Pause</dd>
        </dl>
        <p className="hint">On touch screens, use the on-screen buttons.</p>
      </section>

      {lastResult && (
        <p className="last-battle">
          Last battle: <strong>{lastResult.score} pts</strong> · {formatDuration(lastResult.durationSeconds)} ·{' '}
          {formatEndReason(lastResult.endReason)}
        </p>
      )}

      <PendingMatchesBanner />

      <nav className="row" aria-label="Captain's log">
        <GameButton variant="secondary" size="small" onClick={() => onLog('ranking')}>
          Ranking
        </GameButton>
        <GameButton variant="secondary" size="small" onClick={() => onLog('history')}>
          Match History
        </GameButton>
      </nav>

      <button type="button" className="link-button network-link" onClick={() => setNetworkOpen(true)}>
        Network scenarios
      </button>
      {networkOpen && <NetworkPanel onClose={() => setNetworkOpen(false)} />}
    </Panel>
  );
}
