import { useCallback, useEffect, useState } from 'react';
import { loadGameTextures, type GameTextures } from '../../render/assets';

type LoadState =
  | { status: 'loading'; progress: number }
  | { status: 'ready'; textures: GameTextures }
  | { status: 'error'; message: string };

/** Loads the combat textures before the match starts, with progress and retry. */
export function useGameTextures() {
  const [state, setState] = useState<LoadState>({ status: 'loading', progress: 0 });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;

    loadGameTextures((progress) => {
      if (!cancelled) setState({ status: 'loading', progress });
    })
      .then((textures) => {
        if (!cancelled) setState({ status: 'ready', textures });
      })
      .catch((error: unknown) => {
        console.warn('Asset loading failed', error);
        if (!cancelled) setState({ status: 'error', message: 'Some game files could not be downloaded.' });
      });

    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setState({ status: 'loading', progress: 0 });
    setAttempt((n) => n + 1);
  }, []);

  return { state, retry };
}
