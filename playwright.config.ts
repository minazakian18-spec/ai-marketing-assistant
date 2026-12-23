import { defineConfig, devices } from "@playwright/test";

// Telefoontests. Eerst bouwen (`npm run build`), dan `npm run test:mobiel`.
// Alles draait op voorbeeldgegevens; elk verzoek naar buiten wordt afgevangen.
// Zie tests/mobiel/LEESMIJ.md.
export default defineConfig({
  testDir: "tests/mobiel/specs",
  outputDir: "test-results/mobiel",
  fullyParallel: true,
  workers: 4,
  timeout: 40_000,
  reporter: [["list"]],
  use: { ignoreHTTPSErrors: true, locale: "nl-NL", timezoneId: "Europe/Amsterdam", contextOptions: { reducedMotion: "reduce" }, screenshot: "only-on-failure" },
  projects: [
    { name: "chromium", use: { browserName: "chromium", baseURL: "http://localhost:3131" } },
    // WebKit is de motor van Safari. Die heeft https nodig (zie https.ts).
    { name: "webkit", testIgnore: /computer|snelheid/, use: { browserName: "webkit", baseURL: "https://localhost:3441", userAgent: devices["iPhone 14"].userAgent } },
  ],
  webServer: [
    { command: "npx next start -p 3131", url: "http://localhost:3131/login", reuseExistingServer: true, timeout: 60_000 },
    { command: "node --experimental-strip-types tests/mobiel/https.ts 3131 3441", url: "https://localhost:3441/login", ignoreHTTPSErrors: true, reuseExistingServer: true, timeout: 60_000 },
  ],
});
