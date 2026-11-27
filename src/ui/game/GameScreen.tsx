import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { GameController, type MatchSummary } from '../../engine/GameController';
import { createMatchConfig, type GameConfig, type PlayerOptions } from '../../game/config';
import { randomSeed } from '../../game/rng';
import { urlFlags } from '../../lib/preferences';
import type { GameTextures } from '../../render/assets';
import { GameButton } from '../components/Button';
import { Panel } from '../components/Panel';
import { Hud } from './Hud';
import { PauseDialog } from './PauseDialog';
import { TouchControls } from './TouchControls';
import { useGameTextures } from './useGameTextures';

interface GameScreenProps {
  options: PlayerOptions;
  onFinished: (summary: MatchSummary, config: GameConfig) => void;
  onMainMenu: () => void;
}

/** Combat screen: loads the textures first, then runs one match at a time. */
export function GameScreen({ options, onFinished, onMainMenu }: GameScreenProps) {
  const { state, retry } = useGameTextures();
  // Changing the key mounts a brand-new CombatView, which means a brand-new match.
  const [matchKey, setMatchKey] = useState(0);

  if (state.status === 'loading') {
    const percent = Math.round(state.progress * 100);
    return (
      <Panel title="Preparing the fleet" titleId="loading-title">
        <div
          className="progress"
          role="progressbar"
          aria-label="Loading game assets"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <div className="progress__fill" style={{ width: `${percent}%` }} />
        </div>
        <p className="tagline" data-testid="loading-percent">
          Loading assets… {percent}%
        </p>
      </Panel>
    );
  }

  if (state.status === 'error') {
    return (
      <Panel title="Could not load the game" titleId="load-error-title">
        <p className="field-error" role="alert">
          {state.message} Check your connection and try again.
        </p>
        <div className="stack">
          <GameButton onClick={retry}>Retry</GameButton>
          <GameButton variant="secondary" onClick={onMainMenu}>
            Main Menu
          </GameButton>
        </div>
      </Panel>
    );
  }

  return (
    <CombatView
      key={matchKey}
      textures={state.textures}
      options={options}
      onFinished={onFinished}
      onRestart={() => setMatchKey((k) => k + 1)}
      onMainMenu={onMainMenu}
    />
  );
}

interface CombatViewProps {
  textures: GameTextures;
  options: PlayerOptions;
  onFinished: (summary: MatchSummary, config: GameConfig) => void;
  onRestart: () => void;
  onMainMenu: () => void;
}

declare global {
  interface Window {
    /** Only defined with ?test=1. Lets Playwright read the state and control the clock. */
    __pirate?: {
      controller: GameController;
      state: () => unknown;
    };
  }
}

function CombatView({ textures, options, onFinished, onRestart, onMainMenu }: CombatViewProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [controller, setController] = useState<GameController | null>(null);
  // Snapshot of the options taken when this match starts: later changes only affect new matches.
  const [setup] = useState(() => {
    const flags = urlFlags();
    return {
      config: createMatchConfig(options),
      seed: flags.seed ?? randomSeed(),
      matchId: crypto.randomUUID(),
      testMode: flags.testMode,
      manualClock: flags.manualClock,
      invinciblePlayer: flags.invinciblePlayer,
    };
  });

  // Keep the latest callback without re-creating the match when the parent re-renders.
  const onFinishedRef = useRef(onFinished);
  useEffect(() => {
    onFinishedRef.current = onFinished;
  }, [onFinished]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    // React Strict Mode runs effects twice in development. The flag makes sure
    // a controller created after the cleanup is destroyed right away.
    let disposed = false;
    let created: GameController | null = null;

    GameController.create({
      host,
      textures,
      config: setup.config,
      seed: setup.seed,
      matchId: setup.matchId,
      testMode: setup.testMode,
      manualClock: setup.manualClock,
      invinciblePlayer: setup.invinciblePlayer,
      onEnd: (summary) => onFinishedRef.current(summary, setup.config),
    }).then((instance) => {
      if (disposed) {
        instance.destroy();
        return;
      }
      created = instance;
      setController(instance);
      if (setup.testMode) {
        window.__pirate = {
          controller: instance,
          state: () => ({
            ...instance.sim.snapshot(),
            player: { ...instance.sim.player },
            enemies: instance.sim.enemies.map((e) => ({ id: e.id, kind: e.kind, x: e.x, y: e.y, hp: e.hp })),
            projectiles: instance.sim.projectiles.length,
            config: instance.sim.config,
          }),
        };
      }
    });

    return () => {
      disposed = true;
      created?.destroy();
      if (window.__pirate?.controller === created) delete window.__pirate;
    };
  }, [textures, setup]);

  // Phones: the game is played in landscape. In portrait, pause and ask to rotate.
  useEffect(() => {
    if (!controller) return;
    const portrait = window.matchMedia('(orientation: portrait) and (pointer: coarse)');
    const check = () => {
      if (portrait.matches) controller.pause();
    };
    check();
    portrait.addEventListener('change', check);
    return () => portrait.removeEventListener('change', check);
  }, [controller]);

  return (
    <div className="combat">
      <div className="combat__canvas" ref={hostRef} data-testid="game-canvas" />
      {controller && (
        <CombatOverlay controller={controller} onRestart={onRestart} onMainMenu={onMainMenu} />
      )}
      <div className="rotate-hint" role="alert">
        Rotate your device to landscape to play.
      </div>
    </div>
  );
}

function CombatOverlay({
  controller,
  onRestart,
  onMainMenu,
}: {
  controller: GameController;
  onRestart: () => void;
  onMainMenu: () => void;
}) {
  const snap = useSyncExternalStore(controller.store.subscribe, controller.store.getSnapshot);

  return (
    <>
      <Hud store={controller.store} onPause={() => controller.pause()} />
      <TouchControls input={controller.input} />
      {snap.status === 'paused' && (
        <PauseDialog onResume={() => controller.resume()} onRestart={onRestart} onMainMenu={onMainMenu} />
      )}
    </>
  );
}
