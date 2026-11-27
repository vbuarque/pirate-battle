import { expect, test } from '@playwright/test';
import { advance, openApp, startMatch } from './helpers.ts';

test.describe('Visual regression', () => {
  test('main menu @mobile', async ({ page }) => {
    await openApp(page);
    await expect(page).toHaveScreenshot('menu.png');
  });

  test('arena in a stable state', async ({ page }) => {
    await openApp(page, { seed: 1 });
    await startMatch(page);
    await advance(page, 4); // one Chaser on screen, nothing random
    await expect(page).toHaveScreenshot('arena.png');
  });

  test('result screen', async ({ page }) => {
    await openApp(page, { seed: 1 });
    await startMatch(page);
    await advance(page, 200);
    await expect(page.getByTestId('record-status')).toHaveAttribute('data-status', 'saved');
    await expect(page).toHaveScreenshot('result.png');
  });
});
