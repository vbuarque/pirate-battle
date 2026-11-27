import { expect, test } from '@playwright/test';
import { openApp } from './helpers.ts';

test.describe("Captain's Log", () => {
  test('ranking shows loading, then a paginated table @mobile', async ({ page }) => {
    await openApp(page, { scenario: 'slow' });
    await page.getByRole('button', { name: 'Ranking' }).click();
    await expect(page.getByText('Loading ranking…')).toBeVisible();

    const table = page.getByTestId('ranking-table');
    await expect(table).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('Page 1 of 2')).toBeVisible();
    await expect(table.locator('tbody tr')).toHaveCount(5);
    // Highest score first.
    await expect(table.locator('tbody tr').first()).toContainText('01');

    await page.getByRole('button', { name: 'Next page' }).click();
    await expect(page.getByText('Page 2 of 2')).toBeVisible({ timeout: 10_000 });
    await expect(table.locator('tbody tr')).toHaveCount(3);
    await expect(page.getByRole('button', { name: 'Next page' })).toBeDisabled();
  });

  test('many pages', async ({ page }) => {
    await openApp(page, { scenario: 'many-pages' });
    await page.getByRole('button', { name: 'Ranking' }).click();
    await expect(page.getByText('Page 1 of 10')).toBeVisible();
  });

  test('empty lists', async ({ page }) => {
    await openApp(page, { scenario: 'empty' });
    await page.getByRole('button', { name: 'Ranking' }).click();
    await expect(page.getByText('No battles with these settings yet.')).toBeVisible();
    await page.getByRole('tab', { name: 'Match History' }).click();
    await expect(page.getByText('You have not finished a battle yet.')).toBeVisible();
  });

  test('errors are shown and can be retried', async ({ page }) => {
    await openApp(page, { scenario: 'server-error' });
    await page.getByRole('button', { name: 'Ranking' }).click();
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('Could not load the ranking', { timeout: 15_000 });
    await expect(alert).toContainText('HTTP 500');

    // The server recovers, the player retries.
    await page.evaluate(() => localStorage.setItem('pirate-battle:network-scenario', JSON.stringify('normal')));
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByTestId('ranking-table')).toBeVisible();
  });

  test('only the failing tab shows an error', async ({ page }) => {
    await openApp(page, { scenario: 'ranking-error' });
    await page.getByRole('button', { name: 'Match History' }).click();
    await expect(page.getByText('You have not finished a battle yet.')).toBeVisible();
    await page.getByRole('tab', { name: 'Ranking' }).click();
    await expect(page.getByRole('alert')).toContainText('HTTP 503', { timeout: 15_000 });
  });

  test('a timeout shows a clear message', async ({ page }) => {
    await openApp(page, { scenario: 'timeout', apiTimeoutMs: 1500 });
    await page.getByRole('button', { name: 'Match History' }).click();
    await expect(page.getByRole('alert')).toContainText('took too long', { timeout: 20_000 });
  });
});
