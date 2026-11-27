import { expect, test } from '@playwright/test';
import { advance, openApp, startMatch } from './helpers.ts';

test.describe('Match registration', () => {
  test('a finished match appears once in history and ranking @mobile', async ({ page }) => {
    await openApp(page);
    await startMatch(page);
    await advance(page, 200);
    await expect(page.getByTestId('record-status')).toHaveAttribute('data-status', 'saved');

    await page.getByRole('button', { name: 'Main Menu' }).click();
    await page.getByRole('button', { name: 'Match History' }).click();
    await expect(page.getByTestId('history-table').locator('tbody tr')).toHaveCount(1);

    await page.getByRole('tab', { name: 'Ranking' }).click();
    await expect(page.getByTestId('ranking-table')).toBeVisible();
    // Our low score is on the last page; it is marked with the "You" badge.
    const pageLabel = await page.getByText(/^Page 1 of \d+$/).textContent();
    const totalPages = Number(pageLabel!.split(' of ')[1]);
    for (let n = 2; n <= totalPages; n++) {
      await page.getByRole('button', { name: 'Next page' }).click();
      await expect(page.getByText(`Page ${n} of ${totalPages}`)).toBeVisible();
    }
    await expect(page.locator('.you-badge')).toHaveCount(1);
  });

  test('a match finished while offline is kept and sent after a refresh', async ({ page }) => {
    await openApp(page, { scenario: 'register-offline' });
    await startMatch(page);
    await advance(page, 200);
    await expect(page.getByTestId('record-status')).toHaveAttribute('data-status', 'failed');

    // Refresh: the record is still pending on this device.
    await page.reload();
    await expect(page.getByTestId('record-status')).toHaveAttribute('data-status', /pending|sending|failed/);
    await page.getByRole('button', { name: 'Main Menu' }).click();
    await expect(page.getByText('1 battle waiting to be saved.')).toBeVisible();

    // The API comes back: choosing the normal scenario retries the pending record.
    await page.getByRole('button', { name: 'Network scenarios' }).click();
    await page.getByLabel('Simulated API condition').selectOption('normal');
    await page.getByRole('button', { name: 'Close' }).click();
    await expect(page.getByText('waiting to be saved')).toBeHidden();

    await page.getByRole('button', { name: 'Match History' }).click();
    await expect(page.getByTestId('history-table').locator('tbody tr')).toHaveCount(1);
  });

  test('history and ranking update in the background after a new match', async ({ page }) => {
    await openApp(page);
    await page.getByRole('button', { name: 'Match History' }).click();
    await expect(page.getByText('You have not finished a battle yet.')).toBeVisible();
    await page.getByRole('button', { name: 'Main Menu' }).click();

    await startMatch(page);
    await advance(page, 200);
    await page.getByRole('button', { name: 'Main Menu' }).click();
    await page.getByRole('button', { name: 'Match History' }).click();
    await expect(page.getByTestId('history-table').locator('tbody tr')).toHaveCount(1);
  });
});
