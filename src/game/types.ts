import type { GameConfig } from './config';

export type ShipKind = 'player' | 'chaser' | 'shooter';
export type Team = 'player' | 'enemy';
export type EndReason = 'time_up' | 'destroyed';
export type MatchStatus = 'running' | 'paused' | 'ended';

export interface Ship {
  id: number;
  kind: ShipKind;
  x: number;
  y: number;
  /** Heading in radians. 0 points right, PI/2 points down (screen space). */
  angle: number;
  hp: number;
  maxHp: number;
  radius: number;
  alive: boolean;
  /** Seconds left before each weapon can fire again. */
  cooldowns: { front: number; left: number; right: number };
}

export interface Projectile {
  id: number;
  team: Team;
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  /** Seconds left before the projectile disappears. */
  life: number;
}

export interface PlayerInput {
  forward: boolean;
  turnLeft: boolean;
  turnRight: boolean;
  fireFront: boolean;
  fireLeft: boolean;
  fireRight: boolean;
}

export const EMPTY_INPUT: PlayerInput = {
  forward: false,
  turnLeft: false,
  turnRight: false,
  fireFront: false,
  fireLeft: false,
  fireRight: false,
};

/** One-off things that happened during a step, consumed by the renderer. */
export type GameEvent =
  | { type: 'shot'; x: number; y: number; angle: number; team: Team }
  | { type: 'hit'; x: number; y: number }
  | { type: 'splash'; x: number; y: number }
  | { type: 'destroyed'; x: number; y: number; shipId: number }
  | { type: 'ended'; reason: EndReason };

/** Small, stable summary of the match used by React (HUD, result screen). */
export interface MatchSnapshot {
  status: MatchStatus;
  score: number;
  hp: number;
  maxHp: number;
  /** Whole seconds left, rounded up. */
  secondsLeft: number;
  /** Active play time in seconds. */
  elapsed: number;
  endReason: EndReason | null;
}

export interface MatchSetup {
  config: GameConfig;
  seed: number;
}
