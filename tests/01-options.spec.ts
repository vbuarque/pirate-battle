import { expect, test } from '@playwright/test';
import { openApp } from './helpers.ts';

test.describe('Options', () => {
  test('validates, saves and keeps the options after a refresh @mobile', async ({ page }) => {
    await openApp(page);
    await page.getByRole('button', { name: 'Options' }).click();

    const session = page.getByRole('spinbutton', { name: 'Game session time' });
    const spawn = page.getByRole('spinbutton', { name: 'Enemy spawn time' });
    await expect(session).toHaveValue('120');
    await expect(spawn).toHaveValue('3');

    // Out of range: error message and Save disabled.
    await session.fill('30');
    await expect(page.getByRole('alert')).toContainText('between 60 and 180');
    await expect(session).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled();

    await spawn.fill('0');
    await expect(page.getByText('between 0.5 and 10')).toBeVisible();

    // Valid values, using the input and the +/- buttons.
    await session.fill('90');
    await spawn.fill('4');
    await page.getByRole('button', { name: 'Increase Enemy spawn time' }).click();
    await expect(spawn).toHaveValue('4.5');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Options saved' })).toBeVisible();

    // A refresh goes back to the menu; the saved values are still there.
    await page.reload();
    await page.getByRole('button', { name: 'Options' }).click();
    await expect(page.getByRole('spinbutton', { name: 'Game session time' })).toHaveValue('90');
    await expect(page.getByRole('spinbutton', { name: 'Enemy spawn time' })).toHaveValue('4.5');
  });
});
