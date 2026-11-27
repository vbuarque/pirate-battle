import { expect, test } from '@playwright/test';
import { openApp } from './helpers.ts';

test('shows an error when an asset fails and loads after Retry', async ({ page }) => {
  await openApp(page);

  // Break one texture download.
  // context.route also sees requests that go through the MSW service worker.
  await page.context().route('**/ships/ship_5.png', (route) => route.abort());
  await page.getByRole('button', { name: 'Play' }).click();
  await expect(page.getByRole('heading', { name: 'Could not load the game' })).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('could not be downloaded');

  // Network is back: Retry loads everything and starts the match.
  await page.context().unroute('**/ships/ship_5.png');
  await page.getByRole('button', { name: 'Retry' }).click();
  await page.waitForFunction(() => Boolean(window.__pirate));
  await expect(page.getByTestId('hud-hp')).toHaveText('100 / 100');
});

test('shows loading progress before the match', async ({ page }) => {
  await openApp(page);
  // Slow down the textures a little so the progress bar is visible.
  await page.context().route('**/png/default/**', async (route) => {
    await new Promise((r) => setTimeout(r, 150));
    await route.continue();
  });
  await page.getByRole('button', { name: 'Play' }).click();
  await expect(page.getByRole('progressbar', { name: 'Loading game assets' })).toBeVisible();
  await page.waitForFunction(() => Boolean(window.__pirate));
});
