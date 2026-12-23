import { defineConfig } from '@playwright/test';

/** Las pruebas corren sobre la compilación de demo servida con las cabeceras de producción (tools/serve.mjs), no sobre ng serve. */
const PORT = Number(process.env['E2E_PORT'] ?? 4332);
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: process.env['CI'] ? 2 : 5,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  forbidOnly: !!process.env['CI'],
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`, locale: 'es-PE', serviceWorkers: 'block', trace: process.env['PW_TRACE'] ? 'retain-on-failure' : 'off',
    // PW_CHROMIUM permite usar un Chromium ya instalado en vez de descargar el de esta versión.
    launchOptions: process.env['PW_CHROMIUM'] ? { executablePath: process.env['PW_CHROMIUM'] } : {},
  },
  webServer: { command: `node tools/serve.mjs dist/demo/browser ${PORT}`, port: PORT, reuseExistingServer: false },
});
