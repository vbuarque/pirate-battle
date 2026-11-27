import { expect, test } from '@playwright/test';
import { advance, openApp, startMatch, state } from './helpers.ts';

test.describe('Navigation', () => {
  test('an abandoned match is not registered', async ({ page }) => {
    await openApp(page);
    await startMatch(page);
    await advance(page, 5);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Main Menu' }).click();

    await page.getByRole('button', { name: 'Match History' }).click();
    await expect(page.getByText('You have not finished a battle yet.')).toBeVisible();
  });

  test('going back and forth between screens leaves no leftovers', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });

    await openApp(page);
    for (let i = 0; i < 4; i++) {
      await startMatch(page);
      await advance(page, 1);
      await expect(page.locator('canvas')).toHaveCount(1);
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Main Menu' }).click();
      await expect(page.locator('canvas')).toHaveCount(0);
      expect(await page.evaluate(() => window.__pirate)).toBeUndefined();
      await page.getByRole('button', { name: 'Options' }).click();
      await page.getByRole('button', { name: 'Main Menu' }).click();
    }
    expect(errors).toEqual([]);
  });

  test('touch controls steer and fire @mobile', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'Touch controls are only shown on touch devices');
    await openApp(page);
    await startMatch(page);
    await expect(page.getByTestId('touch-controls')).toBeVisible();

    const pressFor = async (label: string, seconds: number) => {
      const box = (await page.getByRole('button', { name: label }).boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await advance(page, seconds);
      await page.mouse.up();
    };

    const start = await state(page);
    await pressFor('Sail forward', 1);
    const moved = await state(page);
    expect(start.player.y - moved.player.y).toBeGreaterThan(150);

    await pressFor('Turn right', 0.5);
    expect((await state(page)).player.angle).toBeGreaterThan(moved.player.angle);

    await pressFor('Fire front cannon', 0.05);
    expect((await state(page)).projectiles).toBe(1);
  });
});
