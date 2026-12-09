import { expect, test } from '@playwright/test';
import { login } from './helpers.js';

test('admin can add, edit and delete a question', async ({ page }) => {
  await login(page, 'Admin');
  await expect(page.getByText('Question bank')).toBeVisible();

  // Add
  await page.getByRole('button', { name: 'Add question' }).click();
  const form = page.getByRole('dialog');
  await form.getByRole('button', { name: 'Add question' }).click();
  await expect(form.getByRole('alert')).toContainText('required');

  await page.locator('#q-text').fill('Which company created JavaScript?');
  const options = ['Microsoft', 'Netscape', 'Sun Microsystems', 'Google'];
  for (const [i, text] of options.entries()) {
    await form.getByLabel(`Option ${'ABCD'[i]}`, { exact: true }).fill(text);
  }
  await form.getByLabel('Option B is correct').check();
  await form.getByRole('button', { name: 'Add question' }).click();
  await expect(page.getByText('Question added')).toBeVisible();

  // Edit (find it with search)
  await page.getByRole('searchbox').fill('created JavaScript');
  const card = page.locator('li', { hasText: 'Which company created JavaScript?' }).first();
  await card.getByRole('button', { name: 'Edit' }).click();
  await page.locator('#q-text').fill('Which company first created JavaScript?');
  await page.getByRole('dialog').getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Question updated')).toBeVisible();
  await page.getByRole('searchbox').fill('');
  await expect(page.getByText('Which company first created JavaScript?')).toBeVisible();

  // Delete
  await page.locator('li', { hasText: 'first created JavaScript' }).first().getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Question deleted')).toBeVisible();
  await expect(page.getByText('first created JavaScript')).toHaveCount(0);
});
