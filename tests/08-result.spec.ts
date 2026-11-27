import { expect, test } from '@playwright/test';
import { advance, openApp, startMatch } from './helpers.ts';

test('shows the result and keeps it after a refresh @mobile', async ({ page }) => {
  await openApp(page);
  await startMatch(page);
  await advance(page, 200);

  const score = page.getByTestId('result-score');
  await expect(score).toBeVisible();
  const scoreText = await score.textContent();
  const duration = await page.getByTestId('result-duration').textContent();
  await expect(page.getByTestId('record-status')).toHaveAttribute('data-status', 'saved');

  await page.reload();
  await expect(page.getByTestId('result-score')).toHaveText(scoreText!);
  await expect(page.getByTestId('result-duration')).toHaveText(duration!);

  await page.getByRole('button', { name: 'Main Menu' }).click();
  await expect(page.getByText(`Last battle: ${scoreText} pts`)).toBeVisible();
});
