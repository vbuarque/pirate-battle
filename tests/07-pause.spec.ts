import { expect, test } from '@playwright/test';
import { advance, openApp, startMatch, state } from './helpers.ts';

test.describe('Pause', () => {
  test('manual pause freezes the real clock and needs an action to resume', async ({ page }) => {
    await openApp(page, { realClock: true });
    await page.getByRole('button', { name: 'Play' }).click();
    await page.waitForFunction(() => Boolean(window.__pirate));
    await page.waitForTimeout(300);

    await page.keyboard.press('Escape');
    const dialog = page.getByRole('dialog', { name: 'Paused' });
    await expect(dialog).toBeVisible();
    await expect(page.getByRole('button', { name: 'Resume' })).toBeFocused();

    const frozen = (await state(page)).elapsed;
    await page.waitForTimeout(1500);
    expect((await state(page)).elapsed).toBe(frozen);

    await page.getByRole('button', { name: 'Resume' }).click();
    await expect(dialog).toBeHidden();
    await page.waitForTimeout(500);
    expect((await state(page)).elapsed).toBeGreaterThan(frozen);
  });

  test('losing focus or hiding the tab pauses the game', async ({ page }) => {
    await openApp(page);
    await startMatch(page);

    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible();
    await page.getByRole('button', { name: 'Resume' }).click();

    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible();
    expect((await state(page)).status).toBe('paused');
  });

  test('keys held before the pause do not carry over after resuming', async ({ page }) => {
    await openApp(page);
    await startMatch(page);

    await page.keyboard.down('KeyW');
    await advance(page, 0.2);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Resume' }).click();

    const before = await state(page);
    await advance(page, 1);
    const after = await state(page);
    await page.keyboard.up('KeyW');
    // W is still physically down, but its press happened before the pause.
    expect(after.player.y).toBeCloseTo(before.player.y, 5);
    expect(after.elapsed).toBeCloseTo(before.elapsed + 1, 1);
  });
});
