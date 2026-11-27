import { expect, test } from '@playwright/test';
import { advance, hold, openApp, startMatch, state } from './helpers.ts';

// Long spawn interval: no enemy gets in the way of the movement checks.
const calm = { sessionSeconds: 180, spawnIntervalSeconds: 10 };

test.describe('Movement and collisions', () => {
  test('moves forward along the heading and rotates both ways @mobile', async ({ page }) => {
    await openApp(page, { options: calm });
    await startMatch(page);
    const start = await state(page);

    await hold(page, 'KeyW', 1);
    const moved = await state(page);
    // Starts facing up: y goes down by about moveSpeed * 1s, x stays the same.
    expect(start.player.y - moved.player.y).toBeCloseTo(190, -1);
    expect(moved.player.x).toBeCloseTo(start.player.x, 3);

    await hold(page, 'KeyD', 0.5);
    const right = await state(page);
    expect(right.player.angle - moved.player.angle).toBeCloseTo(1.3, 1);

    await hold(page, 'KeyA', 1);
    const left = await state(page);
    expect(left.player.angle).toBeLessThan(right.player.angle);
  });

  test('stays inside the arena', async ({ page }) => {
    await openApp(page, { options: calm });
    await startMatch(page);
    await hold(page, 'ArrowUp', 5); // way more than the distance to the top edge
    const s = await state(page);
    expect(s.player.y).toBeGreaterThanOrEqual(s.player.radius - 0.01);
    expect(s.player.y).toBeLessThan(s.player.radius + 5);
  });

  test('does not sail through an island', async ({ page }) => {
    await openApp(page, { options: calm });
    await startMatch(page);
    // Sail up to the height of the big island, turn left and push against its coast.
    await hold(page, 'KeyW', 1.3);
    await hold(page, 'KeyA', Math.PI / 2 / 2.6);
    await hold(page, 'KeyW', 3);
    const s = await state(page);
    // Island sand ends at x = 566 (tile 4 + 5 tiles, minus the 10px inset); the hull radius is 30.
    expect(s.player.x).toBeGreaterThanOrEqual(566 + 30 - 0.5);
    expect(s.player.x).toBeLessThan(620);
  });

  test('time does not run without the clock', async ({ page }) => {
    await openApp(page, { options: calm });
    await startMatch(page);
    const before = (await state(page)).elapsed;
    await page.waitForTimeout(500);
    expect((await state(page)).elapsed).toBe(before);
    expect(before).toBe(0);
    await advance(page, 2);
    expect((await state(page)).elapsed).toBeCloseTo(2, 1);
  });
});
