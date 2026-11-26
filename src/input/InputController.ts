import { EMPTY_INPUT, type PlayerInput } from '../game/types';

type Action = keyof PlayerInput;

const KEY_BINDINGS: Record<string, Action> = {
  KeyW: 'forward',
  ArrowUp: 'forward',
  KeyA: 'turnLeft',
  ArrowLeft: 'turnLeft',
  KeyD: 'turnRight',
  ArrowRight: 'turnRight',
  Space: 'fireFront',
  KeyQ: 'fireLeft',
  KeyE: 'fireRight',
};

export const PAUSE_KEYS = ['Escape', 'KeyP'];

/**
 * Collects keyboard and touch input into one PlayerInput.
 * Keys are only captured while `enabled` is true (an active, unpaused match),
 * so menus and dialogs keep normal keyboard behavior.
 */
export class InputController {
  enabled = false;
  private keys = new Set<Action>();
  private touch = new Set<Action>();
  private readonly onPause: () => void;

  constructor(onPause: () => void) {
    this.onPause = onPause;
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
  }

  read(): PlayerInput {
    if (!this.enabled) return EMPTY_INPUT;
    const input = { ...EMPTY_INPUT };
    for (const action of this.keys) input[action] = true;
    for (const action of this.touch) input[action] = true;
    return input;
  }

  /** Called by the on-screen touch buttons. */
  setTouch(action: Action, pressed: boolean): void {
    if (pressed && this.enabled) this.touch.add(action);
    else this.touch.delete(action);
  }

  /** Forgets every pressed key, so nothing "carries over" a pause. */
  reset(): void {
    this.keys.clear();
    this.touch.clear();
  }

  destroy(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.reset();
  }

  private handleKeyDown = (event: KeyboardEvent): void => {
    if (!this.enabled) return;
    if (PAUSE_KEYS.includes(event.code)) {
      event.preventDefault();
      this.onPause();
      return;
    }
    const action = KEY_BINDINGS[event.code];
    if (!action) return;
    event.preventDefault(); // keep Space/arrows from scrolling the page
    this.keys.add(action);
  };

  private handleKeyUp = (event: KeyboardEvent): void => {
    const action = KEY_BINDINGS[event.code];
    if (action) this.keys.delete(action);
  };
}
