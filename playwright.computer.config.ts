import { defineConfig } from "@playwright/test";
import telefoon from "./playwright.config.ts";

// De computerversie. Zelfde voorbeeldgegevens en afscherming als de
// telefoontests: er gaat niets echt weg. Eerst `npm run build`.
const safari = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
export default defineConfig({
  ...telefoon,
  testDir: "tests/computer",
  outputDir: "test-results/computer",
  use: { ...telefoon.use, viewport: { width: 1440, height: 900 } },
  projects: [
    { name: "chromium", use: { browserName: "chromium", baseURL: "http://localhost:3131" } },
    { name: "webkit", use: { browserName: "webkit", baseURL: "https://localhost:3441", userAgent: safari } },
  ],
});
