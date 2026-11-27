import { useId, useRef } from 'react';
import { GameButton } from '../components/Button';
import { useFocusTrap } from '../components/useFocusTrap';

interface PauseDialogProps {
  onResume: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
}

export function PauseDialog({ onResume, onRestart, onMainMenu }: PauseDialogProps) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useFocusTrap(ref, true);

  return (
    <div className="dialog-backdrop">
      <div className="dialog panel panel--normal" role="dialog" aria-modal="true" aria-labelledby={titleId} ref={ref}>
        <h2 className="panel__title" id={titleId}>
          Paused
        </h2>
        <p className="tagline">Ready when you are.</p>
        <div className="stack">
          <GameButton onClick={onResume}>Resume</GameButton>
          <GameButton variant="secondary" onClick={onRestart}>
            Restart
          </GameButton>
          <GameButton variant="secondary" onClick={onMainMenu}>
            Main Menu
          </GameButton>
        </div>
        <p className="hint">Leaving or restarting abandons this battle. It will not be saved.</p>
      </div>
    </div>
  );
}
