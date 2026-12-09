import { defineConfig } from '@playwright/test';
import { API_PORT, E2E_DB_URI, WEB_PORT } from './tests/helpers.js';

// Starts its own API + frontend on separate ports and a separate database,
// so it never touches your dev data and can run while `npm run dev` is up.
export default defineConfig({
  testDir: './tests',
  workers: 1, // tests share one database
  timeout: 60_000,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    // Locally: the Edge already installed on Windows (no browser download).
    // CI: Playwright's Chromium (`npx playwright install chromium`).
    channel: process.env.CI ? undefined : 'msedge',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1366, height: 900 } }, testIgnore: /mobile\.spec/ },
    { name: 'mobile', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, testMatch: /mobile\.spec/ },
  ],
  webServer: [
    {
      command: 'npm run seed -- --reset && npm start',
      cwd: '../server',
      port: API_PORT,
      timeout: 60_000,
      env: {
        PORT: String(API_PORT),
        MONGODB_URI: E2E_DB_URI,
        JWT_SECRET: 'e2e-secret',
        CLIENT_URL: `http://localhost:${WEB_PORT}`,
      },
    },
    {
      command: `npx vite --port ${WEB_PORT}`,
      cwd: '../client',
      port: WEB_PORT,
      timeout: 60_000,
      env: { VITE_API_URL: `http://localhost:${API_PORT}` },
    },
  ],
});
