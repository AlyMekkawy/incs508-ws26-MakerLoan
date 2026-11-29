import { defineConfig } from '@playwright/test';

// Own ports and never reuse a running server: the API must be the throwaway in-memory one,
// because seeding wipes whatever database it is pointed at.
const API = 'http://localhost:4100';

export default defineConfig({
  testDir: './e2e',
  workers: 1, // one shared database and demo clock
  timeout: 90_000,
  expect: { timeout: 15_000 },
  use: { baseURL: 'http://localhost:3100' },
  webServer: [
    {
      command: 'npm run dev -w apps/api',
      url: `${API}/items`,
      env: { MONGODB_URI: '<in-memory>', API_PORT: '4100', WEB_ORIGIN: '' },
      reuseExistingServer: false,
      timeout: 180_000,
    },
    {
      command: 'npm run dev -w apps/web -- -p 3100',
      url: 'http://localhost:3100',
      env: { NEXT_PUBLIC_API_URL: API, NEXT_PUBLIC_MOCK_ROLE: '' },
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
});
