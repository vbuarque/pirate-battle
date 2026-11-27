import type { UseQueryResult } from '@tanstack/react-query';
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { getLocalPlayer } from '../../api/player';
import { errorMessage, useHistory, useRanking } from '../../api/queries';
import type { MatchConfigSnapshot } from '../../api/types';
import { formatDuration, formatEndReason, formatPlayedAt } from '../../lib/preferences';
import { GameButton, RoundButton } from '../components/Button';
import { Panel } from '../components/Panel';
import { PendingMatchesBanner } from '../components/SyncStatusBadge';

export type LogTab = 'ranking' | 'history';

interface CaptainsLogProps {
  initialTab: LogTab;
  config: MatchConfigSnapshot;
  onBack: () => void;
}

const TABS: { id: LogTab; label: string }[] = [
  { id: 'ranking', label: 'Ranking' },
  { id: 'history', label: 'Match History' },
];

export function CaptainsLog({ initialTab, config, onBack }: CaptainsLogProps) {
  const [tab, setTab] = useState<LogTab>(initialTab);
  const baseId = useId();
  const tabRefs = useRef<Record<LogTab, HTMLButtonElement | null>>({ ranking: null, history: null });

  // Arrow keys move between tabs (WAI-ARIA tabs pattern).
  const onTabKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const next: LogTab = tab === 'ranking' ? 'history' : 'ranking';
    setTab(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <Panel title="Captain's Log" size="wide" titleId={`${baseId}-title`}>
      <div className="tabs" role="tablist" aria-label="Captain's log sections" onKeyDown={onTabKeyDown}>
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            ref={(el) => {
              tabRefs.current[id] = el;
            }}
            type="button"
            role="tab"
            id={`${baseId}-tab-${id}`}
            aria-selected={tab === id}
            aria-controls={`${baseId}-panel-${id}`}
            tabIndex={tab === id ? 0 : -1}
            className={`game-button game-button--small ${tab === id ? 'game-button--primary' : 'game-button--secondary'}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <PendingMatchesBanner />

      <div role="tabpanel" id={`${baseId}-panel-${tab}`} aria-labelledby={`${baseId}-tab-${tab}`}>
        {tab === 'ranking' ? <RankingTable config={config} /> : <HistoryTable />}
      </div>

      <div className="stack">
        <GameButton variant="secondary" onClick={onBack}>
          Main Menu
        </GameButton>
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------- ranking

function RankingTable({ config }: { config: MatchConfigSnapshot }) {
  const [page, setPage] = useState(1);
  const query = useRanking(config, page);
  const player = getLocalPlayer();

  return (
    <>
      <p className="table-caption">
        {config.sessionSeconds} second battles · {config.spawnIntervalSeconds} second spawn interval
      </p>
      <QueryState
        name="ranking"
        query={query}
        emptyText="No battles with these settings yet. Be the first!"
        renderTable={(data) => (
          <table className="log-table" data-testid="ranking-table">
            <thead>
              <tr>
                <th scope="col">Rank</th>
                <th scope="col">Captain</th>
                <th scope="col">Points</th>
                <th scope="col">Time</th>
                <th scope="col">Played</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((entry) => {
                const isMe = entry.playerId === player.id;
                return (
                  <tr key={entry.matchId} className={isMe ? 'is-me' : undefined}>
                    <td>{String(entry.rank).padStart(2, '0')}</td>
                    <td>
                      {entry.playerName}
                      {isMe && <span className="you-badge">You</span>}
                    </td>
                    <td>{entry.score}</td>
                    <td>{formatDuration(entry.durationSeconds)}</td>
                    <td>{formatPlayedAt(entry.playedAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      />
      <Pagination page={page} totalPages={query.data?.totalPages ?? 1} onChange={setPage} />
    </>
  );
}

// ---------------------------------------------------------------- history

function HistoryTable() {
  const [page, setPage] = useState(1);
  const player = getLocalPlayer();
  const query = useHistory(player.id, page);

  return (
    <>
      <p className="table-caption">Your recent battles</p>
      <QueryState
        name="match history"
        query={query}
        emptyText="You have not finished a battle yet."
        renderTable={(data) => (
          <table className="log-table" data-testid="history-table">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Points</th>
                <th scope="col">Time</th>
                <th scope="col">Result</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((record) => (
                <tr key={record.matchId}>
                  <td>{formatPlayedAt(record.playedAt)}</td>
                  <td>{record.score}</td>
                  <td>{formatDuration(record.durationSeconds)}</td>
                  <td className={record.endReason === 'destroyed' ? 'is-defeat' : undefined}>
                    {formatEndReason(record.endReason)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      />
      <Pagination page={page} totalPages={query.data?.totalPages ?? 1} onChange={setPage} />
    </>
  );
}

// ------------------------------------------------------- shared rendering

interface QueryStateProps<D extends { totalItems: number }> {
  name: string;
  query: UseQueryResult<D>;
  emptyText: string;
  renderTable: (data: D) => ReactNode;
}

/**
 * The four states of a remote list: loading, error, empty and data.
 * While old data is on screen and a refresh runs, a small "Updating" note
 * appears instead of hiding the table.
 */
function QueryState<D extends { totalItems: number }>({ name, query, emptyText, renderTable }: QueryStateProps<D>) {
  const { data, isPending, isError, isFetching, error, refetch } = query;

  if (isPending) {
    return (
      <div className="table-state" role="status" aria-live="polite">
        <span className="spinner" aria-hidden="true" /> Loading {name}…
      </div>
    );
  }

  if (isError && !data) {
    return (
      <div className="table-state table-state--error" role="alert">
        <p>Could not load the {name}. {errorMessage(error)}</p>
        <GameButton size="small" onClick={() => void refetch()}>
          Try again
        </GameButton>
      </div>
    );
  }

  if (!data || data.totalItems === 0) {
    return (
      <div className="table-state" role="status">
        {emptyText}
      </div>
    );
  }

  return (
    <div className="table-wrap" aria-busy={isFetching}>
      {renderTable(data)}
      <p className="table-note" role="status">
        {isError ? (
          <>
            Could not refresh the {name}. Showing the last saved data.{' '}
            <button type="button" className="link-button" onClick={() => void refetch()}>
              Try again
            </button>
          </>
        ) : isFetching ? (
          'Updating…'
        ) : (
          ''
        )}
      </p>
    </div>
  );
}

function Pagination({ page, totalPages, onChange }: { page: number; totalPages: number; onChange: (page: number) => void }) {
  return (
    <nav className="pagination" aria-label="Pages">
      <RoundButton
        icon="turn_left"
        label="Previous page"
        size={36}
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
      />
      <span aria-live="polite">
        Page {page} of {totalPages}
      </span>
      <RoundButton
        icon="turn_right"
        label="Next page"
        size={36}
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
      />
    </nav>
  );
}
