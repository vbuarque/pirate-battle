import { expect, type Page } from '@playwright/test';

export interface TestState {
  status: 'running' | 'paused' | 'ended';
  score: number;
  hp: number;
  maxHp: number;
  secondsLeft: number;
  elapsed: number;
  endReason: 'time_up' | 'destroyed' | null;
  player: { x: number; y: number; angle: number; radius: number; hp: number };
  enemies: { id: number; kind: 'chaser' | 'shooter'; x: number; y: number; hp: number }[];
  projectiles: number;
  config: { player: { rotationSpeed: number; moveSpeed: number }; spawn: { minDistanceFromPlayer: number } };
}

interface OpenOptions {
  scenario?: string;
  seed?: number;
  /** Use the real clock instead of the manual one (for pause tests). */
  realClock?: boolean;
  /** Shorter Axios timeout, for timeout scenarios. */
  apiTimeoutMs?: number;
  /** Saved options, written to localStorage before the app starts. */
  options?: { sessionSeconds: number; spawnIntervalSeconds: number };
}

/**
 * Opens the app in test mode. Every Playwright test gets a fresh browser
 * context, so localStorage (options, mock database, pending records) starts empty.
 */
export async function openApp(
  page: Page,
  { scenario = 'normal', seed = 7, options, realClock = false, apiTimeoutMs }: OpenOptions = {},
) {
  if (options) {
    await page.addInitScript((value) => {
      if (!localStorage.getItem('pirate-battle:options')) {
        localStorage.setItem('pirate-battle:options', JSON.stringify(value));
      }
    }, options);
  }
  const params = new URLSearchParams({ test: '1', seed: String(seed), scenario });
  if (!realClock) params.set('clock', 'manual');
  if (apiTimeoutMs) params.set('apiTimeout', String(apiTimeoutMs));
  await page.goto(`/?${params}`);
  await expect(page.getByRole('button', { name: 'Play' })).toBeVisible();
}

/** Starts a match. With the manual clock (default), time only moves with advance(). */
export async function startMatch(page: Page) {
  await page.getByRole('button', { name: 'Play' }).click();
  await page.waitForFunction(() => Boolean(window.__pirate));
}

export async function advance(page: Page, seconds: number) {
  await page.evaluate((s) => window.__pirate!.controller.advance(s), seconds);
}

export async function state(page: Page): Promise<TestState> {
  return (await page.evaluate(() => window.__pirate!.state())) as TestState;
}

/** Holds a key while the simulation advances, like a player would. */
export async function hold(page: Page, key: string, seconds: number) {
  await page.keyboard.down(key);
  await advance(page, seconds);
  await page.keyboard.up(key);
}

/** Turns the player (with the real turn keys) until it faces the point (x, y). */
export async function aimAt(page: Page, x: number, y: number) {
  const s = await state(page);
  const target = Math.atan2(y - s.player.y, x - s.player.x);
  let diff = target - s.player.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const seconds = Math.abs(diff) / s.config.player.rotationSpeed;
  if (seconds < 1 / 60) return;
  await hold(page, diff > 0 ? 'KeyD' : 'KeyA', seconds);
}

/**
 * Advances second by second until the match ends, then advances 10 more
 * seconds. Everything runs in one call, before the result screen replaces
 * the match, so the test can compare the state at the end and after it.
 */
export async function runUntilEnd(page: Page): Promise<{ ended: TestState; later: TestState }> {
  return page.evaluate(() => {
    const game = window.__pirate!;
    for (let i = 0; i < 300; i++) {
      game.controller.advance(1);
      if ((game.state() as { status: string }).status === 'ended') break;
    }
    const ended = game.state();
    game.controller.advance(10);
    return { ended, later: game.state() };
  }) as Promise<{ ended: TestState; later: TestState }>;
}

export async function finishMatch(page: Page) {
  await advance(page, 200);
  await expect(page.getByTestId('result-score')).toBeVisible();
}
