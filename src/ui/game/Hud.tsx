import { useSyncExternalStore } from 'react';
import type { MatchSnapshot } from '../../game/types';
import { formatDuration } from '../../lib/preferences';
import type { Store } from '../../lib/store';
import { RoundButton } from '../components/Button';

const HUD = `${import.meta.env.BASE_URL}assets/png/default/ui/hud`;

/**
 * React HUD on top of the canvas. It subscribes to a small snapshot that the
 * game only updates when a shown value changes (about once per second),
 * so React does not re-render every frame.
 */
export function Hud({ store, onPause }: { store: Store<MatchSnapshot>; onPause: () => void }) {
  const snap = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const ratio = snap.maxHp > 0 ? snap.hp / snap.maxHp : 0;
  const fill = ratio > 0.5 ? 'green' : ratio > 0.25 ? 'amber' : 'red';

  return (
    <div className="hud">
      <div className="hud__health">
        <img className="hud__heart" src={`${HUD}/icon_heart.png`} alt="" />
        <div className="health-bar" role="meter" aria-label="Health" aria-valuemin={0} aria-valuemax={snap.maxHp} aria-valuenow={snap.hp}>
          <div className="health-bar__fill-clip" style={{ width: `${ratio * 100}%` }}>
            <img src={`${HUD}/health_fill_${fill}.png`} alt="" />
          </div>
          <span className="health-bar__text" data-testid="hud-hp">
            {snap.hp} / {snap.maxHp}
          </span>
        </div>
      </div>

      <div className="hud__right">
        <div className="counter" aria-label="Score">
          <img src={`${HUD}/icon_score.png`} alt="" />
          <span data-testid="hud-score">{snap.score}</span>
        </div>
        <div className="counter" aria-label="Time left">
          <img src={`${HUD}/icon_time.png`} alt="" />
          <span data-testid="hud-time">{formatDuration(snap.secondsLeft)}</span>
        </div>
        <RoundButton icon="pause" label="Pause" size={52} onClick={onPause} disabled={snap.status !== 'running'} />
      </div>

      {/* Screen readers: polite announcements only for score and match state changes. */}
      <p className="visually-hidden" aria-live="polite" data-testid="hud-live">
        Score {snap.score}. {snap.status === 'paused' ? 'Game paused.' : snap.status === 'ended' ? 'Battle over.' : ''}
      </p>
    </div>
  );
}
