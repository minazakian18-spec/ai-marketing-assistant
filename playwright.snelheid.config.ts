import { defineConfig } from "@playwright/test";

// Wisselen tussen pagina's met een echte login, op een nagebootste database.
// Zie tests/snelheid/LEESMIJ.md: daar staat hoe je de database en de app start.
export default defineConfig({
  testDir: "tests/snelheid/specs",
  outputDir: "test-results/snelheid",
  // Eén voor één: de tests delen een database en meten tijd.
  workers: 1,
  timeout: 60_000,
  reporter: [["list"]],
  use: { ignoreHTTPSErrors: true, locale: "nl-NL", timezoneId: "Europe/Amsterdam", viewport: { width: 1440, height: 900 } },
  projects: [
    { name: "chromium", use: { browserName: "chromium", baseURL: "https://localhost:3441" } },
    { name: "webkit", testIgnore: /doelen/, use: { browserName: "webkit", baseURL: "https://localhost:3441" } },
  ],
  webServer: { command: "node --experimental-strip-types tests/mobiel/https.ts 3131 3441", url: "https://localhost:3441/login", ignoreHTTPSErrors: true, reuseExistingServer: true, timeout: 60_000 },
});
