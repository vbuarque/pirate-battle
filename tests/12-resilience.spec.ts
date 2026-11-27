import { expect, test } from '@playwright/test';
import { advance, openApp, startMatch } from './helpers.ts';

test.describe('Network resilience', () => {
  test('a timeout after saving is retried without creating a duplicate', async ({ page }) => {
    await openApp(page, { scenario: 'register-timeout', apiTimeoutMs: 1500 });
    await startMatch(page);
    await advance(page, 200);

    const status = page.getByTestId('record-status');
    await expect(status).toHaveAttribute('data-status', 'failed', { timeout: 10_000 });
    await expect(status).toContainText('took too long');

    // The server already has the record: the retry gets it back instead of creating another.
    const retry = page.getByRole('button', { name: 'Try saving again' });
    await retry.click();
    await expect(status).toHaveAttribute('data-status', 'saved');

    await page.getByRole('button', { name: 'Main Menu' }).click();
    await page.getByRole('button', { name: 'Match History' }).click();
    await expect(page.getByTestId('history-table').locator('tbody tr')).toHaveCount(1);
  });

  test('a late answer for an old page does not replace newer data', async ({ page }) => {
    // In test mode this scenario answers odd pages in 1.5 s and even pages in 0.1 s.
    await openApp(page, { scenario: 'variable-latency' });
    await page.getByRole('button', { name: 'Ranking' }).click();
    await expect(page.getByText('Page 1 of 2')).toBeVisible({ timeout: 10_000 });

    await page.getByRole('button', { name: 'Next page' }).click();
    await expect(page.getByText('Page 2 of 2')).toBeVisible();
    // Back to page 1 (cached, refetches slowly) and quickly forward to page 2 again.
    await page.getByRole('button', { name: 'Previous page' }).click();
    await page.getByRole('button', { name: 'Next page' }).click();
    const rows = page.getByTestId('ranking-table').locator('tbody tr');
    await expect(rows).toHaveCount(3);

    // Wait for the slow page-1 answer to arrive: page 2 must still be on screen.
    await page.waitForTimeout(2000);
    await expect(page.getByText('Page 2 of 2')).toBeVisible();
    await expect(rows).toHaveCount(3);
  });
});
