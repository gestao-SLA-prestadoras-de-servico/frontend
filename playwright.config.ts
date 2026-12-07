import { defineConfig, devices } from '@playwright/test';

const release = process.env['E2E_BASE'] === 'main';

export default defineConfig({
  testDir: './e2e',
  forbidOnly: Boolean(process.env['CI']),
  retries: 0,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 10_000 },
  reporter: process.env['CI'] ? [['line'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env['PLAYWRIGHT_TEST_BASE_URL'] ?? 'http://localhost:4200',
    actionTimeout: 15_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'interface',
      testMatch: /(?:landing(?:-redesign)?|scroll-motion)\.spec\.ts$/,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'chromium',
      testMatch: '**/integrated/*.spec.ts',
      use: { ...devices['Desktop Chrome'] },
    },
    ...(release
      ? [
          {
            name: 'firefox',
            testMatch: '**/integrated/*.spec.ts',
            grep: /@critico/,
            use: { ...devices['Desktop Firefox'] },
          },
          {
            name: 'webkit',
            testMatch: '**/integrated/*.spec.ts',
            grep: /@critico/,
            use: { ...devices['Desktop Safari'] },
          },
        ]
      : []),
  ],
});
