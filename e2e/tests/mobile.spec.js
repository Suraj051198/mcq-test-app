import { expect, test } from '@playwright/test';
import { login, openTest } from './helpers.js';

const noHorizontalScroll = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test('mobile: test screen puts the question panel below the question', async ({ page }) => {
  await login(page, 'Student');
  expect(await noHorizontalScroll(page)).toBe(true);

  await openTest(page);
  await page.getByRole('radio').nth(3).click();
  await expect(page.getByText('All answers saved')).toBeVisible();

  const question = await page.getByRole('radiogroup').boundingBox();
  const panel = await page.getByRole('heading', { name: 'Questions' }).boundingBox();
  expect(panel.y).toBeGreaterThan(question.y + question.height);
  expect(await noHorizontalScroll(page)).toBe(true);
  await expect(page.getByRole('timer')).toBeVisible();

  await page.getByRole('button', { name: 'Submit test' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Submit test' }).click();
  await page.waitForURL('**/result/**');
  expect(await noHorizontalScroll(page)).toBe(true);

  await page.goto('/history');
  await expect(page.getByText('Test history')).toBeVisible();
  expect(await noHorizontalScroll(page)).toBe(true);
});

test('mobile: admin screen and question form fit the screen', async ({ page }) => {
  await login(page, 'Admin');
  await expect(page.getByText('Question bank')).toBeVisible();
  expect(await noHorizontalScroll(page)).toBe(true);

  await page.getByRole('button', { name: 'Add question' }).click();
  const form = page.getByRole('dialog');
  await expect(form).toBeVisible();
  const box = await form.boundingBox();
  expect(box.width).toBeLessThanOrEqual(390);
  await expect(form.getByRole('button', { name: 'Add question' })).toBeInViewport();
});
