import { mkdirSync } from "node:fs";
import { appSchermen } from "../schermen.ts";
import { expect, test } from "../basis.ts";
import { meten } from "../meten.ts";

// Drukt op elk scherm op elke knop (de server is nagemaakt, er gebeurt niets
// echts) en controleert elk venster of menu dat dan verschijnt, en anders de pagina zelf.
// Met FOTOS=/pad komt van elk venster een foto in die map.
const VENSTER = "dialog[open], [role=menu], [role=dialog]:not(dialog), [role=alertdialog]:not(dialog), .cal-panel, .mb-filters.is-open .mb-filters-body, .mx-recents.is-open, .cal-sidebar";
const map = process.env.FOTOS;
if (map) mkdirSync(map, { recursive: true });
const [width, height] = (process.env.MAAT || "390x844").split("x").map(Number);
test.use({ viewport: { width, height }, actionTimeout: 2000 });

for (const s of appSchermen)
  test("vensters op " + s.naam, async ({ page, naar, fouten }) => {
    test.setTimeout(240_000);
    await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: { writeText: async () => {} } }));
    await naar(s.pad);
    // Uit elke groep gelijke knoppen (dezelfde opmaak en tekst) volstaat er één.
    const knoppen = await page.evaluate(() => {
      const gezien = new Set<string>();
      return [...document.querySelectorAll<HTMLElement>("main button, main summary, .mb-top button")].flatMap((e, i) => {
        if (!e.checkVisibility() || (e as HTMLButtonElement).disabled || e.closest("[inert]")) return [];
        const lijst = e.closest("li, tr, article");
        const soort = lijst ? e.className + (e.querySelector("svg")?.getAttribute("class") || "") + (e.closest("li, tr, article")!.parentElement!.className) : e.className + (e.getAttribute("aria-label") || e.innerText);
        if (gezien.has(soort)) return [];
        gezien.add(soort);
        return [i];
      });
    });
    const gezien = new Set<string>();
    gezien.add(await page.locator("main").innerText());
    const pad = new URL(page.url()).pathname;
    let n = 0, vers = true;
    for (const i of knoppen) {
      if (!vers) await naar(s.pad);
      const knop = page.locator("main button, main summary, .mb-top button").nth(i);
      const naam = ((await knop.getAttribute("aria-label").catch(() => null)) || (await knop.innerText().catch(() => ""))).replace(/\s+/g, " ").slice(0, 40);
      if (!(await knop.click({ timeout: 1200 }).then(() => true, () => false))) { vers = false; continue; }
      await page.waitForTimeout(350);
      const venster = page.locator(VENSTER).last();
      if (!(await venster.isVisible().catch(() => false))) {
        vers = false;
        // Geen venster: dan is er misschien iets op de pagina zelf veranderd.
        if (new URL(page.url()).pathname !== pad) continue;
        const nu = await page.locator("main").innerText().catch(() => "");
        if (!nu || gezien.has(nu)) continue;
        gezien.add(nu);
        const { klein, ...m } = await page.evaluate(meten, undefined);
        if (map) await page.screenshot({ path: `${map}/${s.naam}-${String(n++).padStart(2, "0")}-pagina-${naam.replace(/[^\w]+/g, "_")}.png`, fullPage: true });
        expect.soft({ ...m, klein }, "pagina na knop: " + naam).toEqual({ breder: 0, buiten: [], velden: [], bedekt: [], afgekapt: [], klein: [] });
        continue;
      }
      vers = false;
      const tekst = (await venster.innerText()).slice(0, 60);
      if (gezien.has(tekst)) continue;
      gezien.add(tekst);
      await venster.evaluate((e) => e.setAttribute("data-meten", ""));
      const { klein, ...m } = await page.evaluate(meten, "[data-meten]");
      if (map) await page.screenshot({ path: `${map}/${s.naam}-${String(n++).padStart(2, "0")}-${naam.replace(/[^\w]+/g, "_")}.png` });
      const vak = (await venster.boundingBox())!;
      // Een lijst die in de pagina zelf openklapt schuift mee met de pagina; een
      // zwevend venster moet helemaal in beeld passen.
      const zwevend = await venster.evaluate((e) => {
        for (let n: Element | null = e; n && n !== document.body; n = n.parentElement) if (/fixed|absolute/.test(getComputedStyle(n).position)) return true;
        return false;
      });
      const past = vak.x >= -1 && vak.x + vak.width <= width + 1 && (!zwevend || (vak.y >= -1 && vak.y + vak.height <= height + 1));
      expect.soft({ ...m, klein, past }, "na knop: " + naam).toEqual({ breder: 0, buiten: [], velden: [], bedekt: [], afgekapt: [], klein: [], past: true });
    }
    expect.soft(fouten).toEqual([]);
  });
