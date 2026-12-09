import { MongoClient } from 'mongodb';

export const API_PORT = 5100;
export const WEB_PORT = 5174;
export const E2E_DB_URI = process.env.E2E_MONGODB_URI || 'mongodb://127.0.0.1:27017/mcq_e2e_test';

/** Logs in with the seeded demo account ("Student" or "Admin"). */
export async function login(page, who) {
  await page.goto('/login');
  await page.getByRole('button', { name: new RegExp(who) }).click();
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.waitForURL(who === 'Admin' ? '**/admin' : '**/dashboard');
}

/** Opens the test from the dashboard (starts a new one or resumes). */
export async function openTest(page) {
  await page.getByRole('button', { name: /Start test|Resume test/ }).click();
  await page.waitForURL('**/test');
  await page.getByRole('radiogroup').waitFor();
}

/** Moves the running attempt's deadline, e.g. to simulate time running out. */
export async function setDeadline(msFromNow) {
  const client = await MongoClient.connect(E2E_DB_URI);
  try {
    await client
      .db()
      .collection('attempts')
      .updateOne({ status: 'in_progress' }, { $set: { expiresAt: new Date(Date.now() + msFromNow) } });
  } finally {
    await client.close();
  }
}

export async function countAttempts() {
  const client = await MongoClient.connect(E2E_DB_URI);
  try {
    return await client.db().collection('attempts').countDocuments();
  } finally {
    await client.close();
  }
}

export const toSeconds = (clock) => clock.split(':').reduce((m, s) => m * 60 + Number(s), 0);
