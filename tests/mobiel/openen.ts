import type { BrowserContext, Page } from "@playwright/test";
import { NU, werkruimte } from "./gegevens.ts";

// Testmodus: de app draait op voorbeeldgegevens in de browser, zonder
// database. Alles wat toch naar buiten wil, wordt hier tegengehouden.
export async function testmodus(context: BrowserContext, base: string, gegevens: unknown = werkruimte) {
  await context.addCookies([{ name: "mafix-local-demo", value: "1", url: base }]);
  await context.addInitScript((d) => {
    if (d && !localStorage.getItem("marketing-ai.workspace.v1")) localStorage.setItem("marketing-ai.workspace.v1", JSON.stringify(d));
  }, gegevens);
}
export async function afschermen(context: BrowserContext, base: string) {
  const thuis = new URL(base).host;
  await context.route((u) => u.host !== thuis && u.protocol.startsWith("http"), (r) => r.abort());
}
export async function stil(page: Page) {
  await page.clock.setFixedTime(new Date(NU));
  await page.emulateMedia({ reducedMotion: "reduce" });
}
export async function open(page: Page, pad: string) {
  await page.goto(pad, { waitUntil: "load" });
  await page.waitForFunction(() => !document.querySelector(".ws-boot:not(.ws-access)"), undefined, { timeout: 15000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(350);
}
