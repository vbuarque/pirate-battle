import { useCallback, useState } from 'react';
import { useMatchSync } from './api/matchSyncContext';
import { getLocalPlayer } from './api/player';
import type { MatchRecord } from './api/types';
import type { MatchSummary } from './engine/GameController';
import type { GameConfig, PlayerOptions } from './game/config';
import { loadLastResult, loadOptions, saveLastResult } from './lib/preferences';
import { CaptainsLog, type LogTab } from './ui/screens/CaptainsLog';
import { GameScreen } from './ui/game/GameScreen';
import { MainMenu } from './ui/screens/MainMenu';
import { OptionsScreen } from './ui/screens/OptionsScreen';
import { ResultScreen } from './ui/screens/ResultScreen';

type Screen =
  | { name: 'menu' }
  | { name: 'options' }
  | { name: 'log'; tab: LogTab }
  | { name: 'game' }
  | { name: 'result'; result: MatchRecord };

const SCREEN_KEY = 'pirate-battle:screen';

/**
 * A refresh during a match goes back to the menu (the match is abandoned),
 * but a refresh on the result screen shows the same result again.
 */
function initialScreen(): Screen {
  const last = loadLastResult();
  if (sessionStorage.getItem(SCREEN_KEY) === 'result' && last) return { name: 'result', result: last };
  return { name: 'menu' };
}

export default function App() {
  const [screen, setScreenState] = useState<Screen>(initialScreen);
  const [options, setOptions] = useState<PlayerOptions>(loadOptions);
  const [lastResult, setLastResult] = useState<MatchRecord | null>(loadLastResult);
  const { submit } = useMatchSync();

  const setScreen = useCallback((next: Screen) => {
    sessionStorage.setItem(SCREEN_KEY, next.name);
    setScreenState(next);
  }, []);

  const handleFinished = useCallback(
    (summary: MatchSummary, config: GameConfig) => {
      const player = getLocalPlayer();
      const record: MatchRecord = {
        matchId: summary.matchId,
        playerId: player.id,
        playerName: player.name,
        playedAt: new Date().toISOString(),
        score: summary.score,
        durationSeconds: summary.durationSeconds,
        endReason: summary.endReason,
        config: { sessionSeconds: config.sessionSeconds, spawnIntervalSeconds: config.spawnIntervalSeconds },
      };
      saveLastResult(record);
      setLastResult(record);
      submit(record);
      setScreen({ name: 'result', result: record });
    },
    [setScreen, submit],
  );

  const toMenu = () => setScreen({ name: 'menu' });

  return (
    <main className={`app app--${screen.name}`}>
      {screen.name === 'menu' && (
        <MainMenu
          lastResult={lastResult}
          onPlay={() => setScreen({ name: 'game' })}
          onOptions={() => setScreen({ name: 'options' })}
          onLog={(tab) => setScreen({ name: 'log', tab })}
        />
      )}
      {screen.name === 'options' && <OptionsScreen options={options} onSaved={setOptions} onBack={toMenu} />}
      {screen.name === 'log' && <CaptainsLog initialTab={screen.tab} config={options} onBack={toMenu} />}
      {screen.name === 'game' && <GameScreen options={options} onFinished={handleFinished} onMainMenu={toMenu} />}
      {screen.name === 'result' && (
        <ResultScreen result={screen.result} onPlayAgain={() => setScreen({ name: 'game' })} onMainMenu={toMenu} />
      )}
    </main>
  );
}
