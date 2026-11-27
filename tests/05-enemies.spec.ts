import { expect, test } from '@playwright/test';
import { advance, openApp, startMatch, state } from './helpers.ts';

test.describe('Enemies', () => {
  test('both enemy types appear and spawn far from the player', async ({ page }) => {
    await openApp(page);
    await startMatch(page);

    await advance(page, 3.02);
    let s = await state(page);
    expect(s.enemies.map((e) => e.kind)).toEqual(['chaser']);
    const first = s.enemies[0]!;
    expect(Math.hypot(first.x - s.player.x, first.y - s.player.y)).toBeGreaterThanOrEqual(s.config.spawn.minDistanceFromPlayer);

    await advance(page, 3);
    s = await state(page);
    expect(s.enemies.map((e) => e.kind).sort()).toEqual(['chaser', 'shooter']);
  });

  test('spawns follow the configured interval', async ({ page }) => {
    await openApp(page, { options: { sessionSeconds: 120, spawnIntervalSeconds: 5 } });
    await startMatch(page);
    await advance(page, 4.9);
    expect((await state(page)).enemies).toHaveLength(0);
    await advance(page, 0.15);
    expect((await state(page)).enemies).toHaveLength(1);
  });

  test('a Chaser rams the player, explodes and gives no points', async ({ page }) => {
    await openApp(page, { options: { sessionSeconds: 180, spawnIntervalSeconds: 10 } });
    await startMatch(page);
    await advance(page, 10.05);
    const chaserId = (await state(page)).enemies[0]!.id;

    for (let i = 0; i < 40; i++) {
      await advance(page, 0.25);
      if (!(await state(page)).enemies.some((e) => e.id === chaserId)) break;
    }
    const s = await state(page);
    expect(s.enemies.some((e) => e.id === chaserId)).toBe(false);
    expect(s.hp).toBe(90); // ramDamage is 10
    expect(s.score).toBe(0);
  });

  test('a Shooter approaches and fires when in range', async ({ page }) => {
    await openApp(page, { options: { sessionSeconds: 180, spawnIntervalSeconds: 10 } });
    await startMatch(page);
    await advance(page, 20.05); // second spawn is a Shooter
    let fired = false;
    for (let i = 0; i < 60 && !fired; i++) {
      await advance(page, 0.25);
      const s = await state(page);
      // The player never fires in this test, so any ball comes from an enemy.
      fired = s.projectiles > 0 && s.enemies.some((e) => e.kind === 'shooter');
    }
    expect(fired).toBe(true);
  });
});
