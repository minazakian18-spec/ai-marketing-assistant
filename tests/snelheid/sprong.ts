// Zoekt welke onderdelen verspringen: BASE=… SOORT=pc|telefoon node --experimental-strip-types tests/snelheid/sprong.ts /inzichten /library
import { chromium } from "@playwright/test";
import { klik, openen } from "./wissels.ts";
const browser = await chromium.launch();
await Promise.all(process.argv.slice(2).map(async (route) => {
  const { context, page } = await openen(browser);
  await page.addInitScript(() => {
    const w = window as unknown as { __s: string[] };
    w.__s = [];
    new PerformanceObserver((l) => { for (const e of l.getEntries() as unknown as { value: number; startTime: number; sources: { node: Element | null; previousRect: DOMRect; currentRect: DOMRect }[] }[]) for (const s of e.sources) w.__s.push([e.value.toFixed(3), Math.round(e.startTime), s.node?.nodeName + "." + (s.node as HTMLElement | null)?.className, Math.round(s.previousRect.y) + ">" + Math.round(s.currentRect.y), Math.round(s.previousRect.height) + ">" + Math.round(s.currentRect.height)].join(" ")); }).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto("/contacten");
  await page.waitForTimeout(3500);
  await page.evaluate(() => { (window as unknown as { __s: string[] }).__s = []; });
  await klik(page, route);
  await page.waitForTimeout(4000);
  console.log(route + "\n  " + (await page.evaluate(() => (window as unknown as { __s: string[] }).__s)).join("\n  "));
  await context.close();
}));
await browser.close();
