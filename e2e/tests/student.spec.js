import { expect, test } from '@playwright/test';
import { countAttempts, login, openTest, setDeadline, toSeconds } from './helpers.js';

test('full student flow: start, answer, refresh, submit, result, history', async ({ page }) => {
  // Record every test API response that is sent before submission
  const leaks = [];
  page.on('response', async (res) => {
    const url = res.url();
    if (url.includes('/api/test/') && !url.includes('/result') && res.request().method() !== 'OPTIONS') {
      if ((await res.text().catch(() => '')).includes('correctIndex')) leaks.push(url);
    }
  });

  await login(page, 'Student');
  await openTest(page);
  await expect(page.getByText('Question 1', { exact: false }).first()).toBeVisible();

  // Answer Q1 and Q2
  await page.getByRole('radio').nth(1).click();
  await expect(page.getByText('All answers saved')).toBeVisible();
  await page.getByRole('button', { name: /Next/ }).click();
  await page.getByRole('radio').nth(2).click();
  await expect(page.getByText('2/10 answered')).toBeVisible();
  await expect(page.getByText('All answers saved')).toBeVisible();

  // Refresh: same question, saved answer, timer keeps running
  const questionBefore = await page.locator('h1').innerText();
  const timerBefore = toSeconds(await page.getByRole('timer').innerText());
  await page.waitForTimeout(2100);
  await page.reload();
  await page.getByRole('radiogroup').waitFor();
  await expect(page.locator('h1')).toHaveText(questionBefore);
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(1);
  await expect(page.getByText('2/10 answered')).toBeVisible();
  const timerAfter = toSeconds(await page.getByRole('timer').innerText());
  expect(timerAfter).toBeLessThan(timerBefore);
  expect(timerAfter).toBeGreaterThan(9 * 60);

  // Jump with the panel, then submit with confirmation
  await page.getByRole('button', { name: 'Question 10, not answered' }).click();
  await expect(page.getByRole('button', { name: 'Finish test' })).toBeVisible();
  await page.getByRole('button', { name: 'Submit test' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('8 questions are unanswered');
  await dialog.getByRole('button', { name: 'Submit test' }).click();

  await page.waitForURL('**/result/**');
  await expect(page.getByText('Review answers')).toBeVisible();
  await expect(page.getByText('Your answer')).toHaveCount(2);

  // Back button does not reopen the finished test
  await page.goBack();
  await expect(page).not.toHaveURL(/\/test$/);

  await page.goto('/history');
  await expect(page.getByText('Test history')).toBeVisible();
  await expect(page.getByRole('link', { name: /View/ }).first()).toBeVisible();

  expect(leaks, 'correctIndex must never be sent before submit').toEqual([]);
});

test('auto-submits when the timer reaches 00:00', async ({ page }) => {
  await login(page, 'Student');
  await openTest(page);
  await page.getByRole('radio').first().click();
  await expect(page.getByText('All answers saved')).toBeVisible();

  await setDeadline(4000);
  await page.reload();
  await page.waitForURL('**/result/**', { timeout: 15_000 });
  await expect(page.getByText(/Time ran out/)).toBeVisible();
});

test('refreshing /test after the time is up shows the result, not a new test', async ({ page }) => {
  await login(page, 'Student');
  await openTest(page);
  const before = await countAttempts();

  await setDeadline(-1000); // e.g. browser was closed until after the deadline
  await page.reload();

  await page.waitForURL('**/result/**');
  await expect(page.getByText(/Time ran out/)).toBeVisible();
  expect(await countAttempts()).toBe(before);
});

test('a new student can sign up and reach the dashboard', async ({ page }) => {
  await page.goto('/signup');
  await page.getByLabel('Full name').fill('E2E Student');
  await page.getByLabel('Email').fill(`e2e-${Date.now()}@test.com`);
  await page.getByLabel('Password').fill('Secret@123');
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.waitForURL('**/dashboard');
  await expect(page.getByRole('heading', { name: 'Hi, E2E' })).toBeVisible();
});

test('protected pages: logged-out users go to login, students cannot open admin', async ({ page }) => {
  await page.goto('/dashboard');
  await page.waitForURL('**/login');

  await login(page, 'Student');
  await page.goto('/admin');
  await page.waitForURL('**/dashboard');
});
