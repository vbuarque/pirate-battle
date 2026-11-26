import { Application, type Ticker } from 'pixi.js';
import type { GameConfig } from '../game/config';
import { FIXED_STEP, GameSimulation } from '../game/simulation';
import type { EndReason, MatchSnapshot } from '../game/types';
import { InputController } from '../input/InputController';
import { createStore, type Store } from '../lib/store';
import type { GameTextures } from '../render/assets';
import { GameRenderer } from '../render/GameRenderer';
import { FrameStats } from './FrameStats';

/** A slow frame never advances the game by more than this (avoids "teleports"). */
const MAX_FRAME_SECONDS = 0.25;
/** Delay between the end of the match and the result screen, to show the explosion. */
const END_DELAY_MS = 1200;

export interface MatchSummary {
  matchId: string;
  score: number;
  durationSeconds: number;
  endReason: EndReason;
  seed: number;
}

export interface GameControllerOptions {
  host: HTMLElement;
  textures: GameTextures;
  config: GameConfig;
  seed: number;
  matchId: string;
  /** Called once when the match ends (time up or player destroyed). */
  onEnd: (summary: MatchSummary) => void;
  /** Test mode skips the end delay. */
  testMode?: boolean;
  /** Tests start with the real clock stopped and move time with advance(). */
  manualClock?: boolean;
  /** Profiling only (?test=1&invincible=1): the player cannot die. */
  invinciblePlayer?: boolean;
}

function sameSnapshot(a: MatchSnapshot, b: MatchSnapshot): boolean {
  return (
    a.status === b.status &&
    a.score === b.score &&
    a.hp === b.hp &&
    a.secondsLeft === b.secondsLeft &&
    a.endReason === b.endReason
  );
}

/**
 * Owns one match: the Pixi application, the simulation, the renderer and the
 * input. React creates it when the combat screen mounts and calls destroy()
 * when it unmounts, so nothing keeps running in the background.
 */
export class GameController {
  readonly sim: GameSimulation;
  readonly input: InputController;
  readonly store: Store<MatchSnapshot>;
  readonly frameStats = new FrameStats();

  private readonly app: Application;
  private readonly renderer: GameRenderer;
  private readonly options: GameControllerOptions;
  private accumulator = 0;
  private manualClock = false;
  private endNotified = false;
  private endTimer: number | undefined;
  private destroyed = false;

  /** Creating the Pixi application is async, so construction goes through this factory. */
  static async create(options: GameControllerOptions): Promise<GameController> {
    const app = new Application();
    await app.init({
      resizeTo: options.host,
      background: '#1d6fa5',
      antialias: true,
      // Sharp on high-density screens, but capped so phones do not render 3x pixels.
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
    });
    return new GameController(app, options);
  }

  private constructor(app: Application, options: GameControllerOptions) {
    this.app = app;
    this.options = options;
    this.sim = new GameSimulation(options.config, options.seed);
    this.sim.invinciblePlayer = options.invinciblePlayer ?? false;
    this.input = new InputController(() => this.pause());
    this.input.enabled = true;
    this.manualClock = options.manualClock ?? false;
    this.store = createStore(this.sim.snapshot(), sameSnapshot);

    options.host.appendChild(app.canvas);
    app.canvas.setAttribute('aria-hidden', 'true');

    this.renderer = new GameRenderer(app, options.textures);
    this.renderer.layout(app.screen.width, app.screen.height);
    app.renderer.on('resize', this.handleResize);

    document.addEventListener('visibilitychange', this.handleVisibility);
    window.addEventListener('blur', this.handleBlur);

    app.ticker.add(this.tick);
  }

  get paused(): boolean {
    return this.sim.status === 'paused';
  }

  pause(): void {
    if (this.sim.status !== 'running') return;
    this.sim.pause();
    this.input.enabled = false;
    this.input.reset();
    this.accumulator = 0;
    this.publish();
  }

  /** Resuming always comes from a player action (the Resume button). */
  resume(): void {
    if (this.sim.status !== 'paused') return;
    this.input.reset();
    this.accumulator = 0;
    this.sim.resume();
    this.input.enabled = true;
    this.publish();
  }

  /**
   * Test helper: stop the real clock and advance the simulation by exact
   * amounts with `advance()`. Rules, input and rendering still run normally.
   */
  setManualClock(manual: boolean): void {
    this.manualClock = manual;
    this.accumulator = 0;
  }

  advance(seconds: number): void {
    if (this.destroyed) return;
    const steps = Math.round(seconds / FIXED_STEP);
    for (let i = 0; i < steps && this.sim.status === 'running'; i++) {
      this.sim.step(FIXED_STEP, this.input.read());
    }
    this.renderer.sync(this.sim, steps * FIXED_STEP);
    this.publish();
    this.checkEnd();
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    window.clearTimeout(this.endTimer);
    this.app.ticker.remove(this.tick);
    this.app.renderer.off('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    window.removeEventListener('blur', this.handleBlur);
    this.input.destroy();
    this.renderer.destroy();
    // removeView takes the canvas out of the page; textures stay cached for the next match.
    this.app.destroy({ removeView: true }, { children: true });
  }

  // -------------------------------------------------------------- the loop

  private tick = (ticker: Ticker): void => {
    const frameSeconds = Math.min(ticker.deltaMS / 1000, MAX_FRAME_SECONDS);
    this.frameStats.record(ticker.deltaMS, this.sim.enemies.length + this.sim.projectiles.length + 1);

    let simulated = 0;
    if (this.sim.status === 'running' && !this.manualClock) {
      // Fixed time step: the game advances in equal 1/60 s steps no matter
      // the monitor refresh rate, so speeds and timers are frame-rate independent.
      this.accumulator += frameSeconds;
      while (this.accumulator >= FIXED_STEP && this.sim.status === 'running') {
        this.sim.step(FIXED_STEP, this.input.read());
        this.accumulator -= FIXED_STEP;
        simulated += FIXED_STEP;
      }
    }

    this.renderer.sync(this.sim, simulated);
    this.publish();
    this.checkEnd();
  };

  private publish(): void {
    this.store.set(this.sim.snapshot());
  }

  private checkEnd(): void {
    if (this.sim.status !== 'ended' || this.endNotified) return;
    this.endNotified = true;
    this.input.enabled = false;
    this.input.reset();

    const summary: MatchSummary = {
      matchId: this.options.matchId,
      score: this.sim.score,
      durationSeconds: Math.round(this.sim.elapsed),
      endReason: this.sim.endReason ?? 'time_up',
      seed: this.sim.seed,
    };
    const delay = this.options.testMode ? 0 : END_DELAY_MS;
    this.endTimer = window.setTimeout(() => this.options.onEnd(summary), delay);
  }

  private handleResize = (): void => {
    this.renderer.layout(this.app.screen.width, this.app.screen.height);
  };

  private handleVisibility = (): void => {
    if (document.hidden) this.pause();
  };

  private handleBlur = (): void => {
    this.pause();
  };
}
