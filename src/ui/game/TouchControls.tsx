import type { MouseEvent, PointerEvent } from 'react';
import type { PlayerInput } from '../../game/types';
import type { InputController } from '../../input/InputController';
import { RoundButton } from '../components/Button';

type Action = keyof PlayerInput;

const MOVE: { action: Action; icon: 'turn_left' | 'forward' | 'turn_right'; label: string }[] = [
  { action: 'turnLeft', icon: 'turn_left', label: 'Turn left' },
  { action: 'forward', icon: 'forward', label: 'Sail forward' },
  { action: 'turnRight', icon: 'turn_right', label: 'Turn right' },
];

const FIRE: { action: Action; icon: 'fire_left' | 'fire_front' | 'fire_right'; label: string }[] = [
  { action: 'fireLeft', icon: 'fire_left', label: 'Fire left broadside' },
  { action: 'fireFront', icon: 'fire_front', label: 'Fire front cannon' },
  { action: 'fireRight', icon: 'fire_right', label: 'Fire right broadside' },
];

/**
 * On-screen buttons for touch devices. Each button holds its own pointer,
 * so the player can steer and fire with two fingers at the same time.
 */
export function TouchControls({ input }: { input: InputController }) {
  const bind = (action: Action) => ({
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      // Capturing keeps the button "held" even if the finger slides a little.
      if (e.pointerType !== 'mouse') e.currentTarget.setPointerCapture(e.pointerId);
      input.setTouch(action, true);
    },
    onPointerUp: () => input.setTouch(action, false),
    onPointerCancel: () => input.setTouch(action, false),
    onLostPointerCapture: () => input.setTouch(action, false),
    onContextMenu: (e: MouseEvent<HTMLButtonElement>) => e.preventDefault(),
  });

  return (
    <div className="touch-controls" data-testid="touch-controls">
      <div className="touch-controls__group">
        {MOVE.map(({ action, icon, label }) => (
          <RoundButton key={action} icon={icon} label={label} size={64} tabIndex={-1} {...bind(action)} />
        ))}
      </div>
      <div className="touch-controls__group">
        {FIRE.map(({ action, icon, label }) => (
          <RoundButton key={action} icon={icon} label={label} size={64} tabIndex={-1} {...bind(action)} />
        ))}
      </div>
    </div>
  );
}
