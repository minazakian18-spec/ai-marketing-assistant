// Maakt foto's van alle schermen en schrijft de metingen op. Los te draaien:
//   BASE=http://localhost:3131 MAAT=390x844 UIT=/pad node --experimental-strip-types tests/mobiel/fotos.ts
import { chromium, webkit } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { appSchermen, losseSchermen, marketingSchermen } from "./schermen.ts";
import { afschermen, open, stil, testmodus } from "./openen.ts";
import { meten } from "./meten.ts";
import { echtAccount } from "./nabootsing.ts";

const base = process.env.BASE || "http://localhost:3131";
const uit = process.env.UIT || "test-results/fotos";
const filter = process.env.ALLEEN ? new RegExp(process.env.ALLEEN) : null;
mkdirSync(uit, { recursive: true });
const browser = await (process.env.MOTOR === "webkit" ? webkit : chromium).launch();
const verslag: Record<string, unknown> = {};
for (const maat of (process.env.MAAT || "390x844").split(",")) {
  const [width, height] = maat.split("x").map(Number);
  const mobiel = width < 1024;
  const wachtrij = process.env.ECHT ? appSchermen.map((s) => ({ ...s, demo: true })).filter((s) => !filter || filter.test(s.naam)) : [...appSchermen.map((s) => ({ ...s, demo: true })), ...losseSchermen.map((s) => ({ ...s, demo: false })), ...marketingSchermen.map((s) => ({ ...s, demo: false }))].filter((s) => !filter || filter.test(s.naam));
  await Promise.all(
    [0, 1, 2, 3].map(async () => {
      for (let s = wachtrij.shift(); s; s = wachtrij.shift()) {
        const context = await browser.newContext({ ignoreHTTPSErrors: true, baseURL: base, viewport: { width, height }, isMobile: mobiel && process.env.MOTOR !== "webkit" ? true : undefined, hasTouch: mobiel, locale: "nl-NL", timezoneId: "Europe/Amsterdam", reducedMotion: "reduce" });
        await afschermen(context, base);
        if (s.demo) await testmodus(context, base);
        if (s.demo && process.env.ECHT) await echtAccount(context, base);
        // Bijvoorbeeld COOKIES="mafix-theme=donker;mafix-sidebar=collapsed".
        for (const c of (process.env.COOKIES || "").split(";").filter(Boolean)) await context.addCookies([{ name: c.split("=")[0], value: c.split("=")[1], url: base }]);
        const page = await context.newPage();
        const fouten: string[] = [];
        page.on("pageerror", (e) => fouten.push("pagina: " + e.message.slice(0, 160)));
        page.on("console", (m) => m.type() === "error" && fouten.push("console: " + m.text().slice(0, 160)));
        try {
          await stil(page);
          await open(page, s.pad);
          await page.addStyleTag({ content: "nextjs-portal { display: none }" });
          verslag[s.naam + "@" + maat] = { ...(await page.evaluate(meten, undefined)), hoogte: await page.evaluate(() => document.documentElement.scrollHeight), fouten };
          await page.screenshot({ path: `${uit}/${s.naam}-${width}.png`, fullPage: !process.env.VENSTER, animations: "disabled", caret: "hide" });
        } catch (e) {
          verslag[s.naam + "@" + maat] = { mislukt: String(e).slice(0, 200), fouten };
        }
        await context.close();
      }
    }),
  );
}
await browser.close();
writeFileSync(`${uit}/verslag.json`, JSON.stringify(verslag, null, 1));
