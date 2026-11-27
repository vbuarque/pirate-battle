import { expect, test } from '@playwright/test';
import { advance, openApp, runUntilEnd, startMatch, state } from './helpers.ts';

test.describe('End of match', () => {
  test('ends when the time is up', async ({ page }) => {
    // Seed 3 + sailing in circles: the ship survives the 60 seconds (checked offline).
    await openApp(page, { seed: 3, options: { sessionSeconds: 60, spawnIntervalSeconds: 10 } });
    await startMatch(page);
    await page.keyboard.down('KeyW');
    await page.keyboard.down('KeyD');
    await advance(page, 61);
    await page.keyboard.up('KeyW');
    await page.keyboard.up('KeyD');

    await expect(page.getByRole('heading', { name: 'Battle complete' })).toBeVisible();
    await expect(page.getByTestId('result-reason')).toHaveText('Time up');
    await expect(page.getByTestId('result-duration')).toHaveText('01:00');
  });

  test('ends when the player is destroyed and the simulation stops @mobile', async ({ page }) => {
    await openApp(page);
    await startMatch(page);

    const { ended, later } = await runUntilEnd(page);
    expect(ended.status).toBe('ended');
    expect(ended.endReason).toBe('destroyed');
    expect(ended.hp).toBe(0);

    // Nothing moves, spawns or scores after the end.
    expect(later.elapsed).toBe(ended.elapsed);
    expect(later.enemies).toEqual(ended.enemies);
    expect(later.score).toBe(ended.score);
    expect(later.projectiles).toBe(ended.projectiles);

    await expect(page.getByRole('heading', { name: 'Your ship sank' })).toBeVisible();
  });

  test('Play Again and Restart start a clean match', async ({ page }) => {
    await openApp(page);
    await startMatch(page);
    await advance(page, 8);
    expect((await state(page)).enemies.length).toBeGreaterThan(0);

    await page.evaluate(() => {
      (window as unknown as { __old: unknown }).__old = window.__pirate!.controller;
    });
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Restart' }).click();
    // Wait for the new match (a different controller), then stop its clock.
    await page.waitForFunction(
      () => Boolean(window.__pirate) && window.__pirate!.controller !== (window as unknown as { __old: unknown }).__old,
    );
    const fresh = await state(page);
    expect(fresh).toMatchObject({ score: 0, hp: 100, status: 'running', projectiles: 0 });
    expect(fresh.elapsed).toBeLessThan(1);
    expect(fresh.enemies).toHaveLength(0);
    await expect(page.locator('canvas')).toHaveCount(1);

    await advance(page, 200);
    await page.getByRole('button', { name: 'Play Again' }).click();
    await page.waitForFunction(() => Boolean(window.__pirate) && (window.__pirate!.state() as { elapsed: number }).elapsed < 1);
    await expect(page.getByTestId('hud-hp')).toHaveText('100 / 100');
    await expect(page.getByTestId('hud-score')).toHaveText('0');
  });
});
