import { mkdirSync } from "node:fs";
import type { Page } from "@playwright/test";
import { emptyWorkspace } from "../../../src/lib/storage.ts";
import { expect, test } from "../basis.ts";
import { meten } from "../meten.ts";
import { antwoord, type Aanpassing } from "../nabootsing.ts";
import { appSchermen } from "../schermen.ts";

// Elk scherm als er nog niets is, terwijl het laadt en als de server een fout
// geeft. Met FOTOS=/pad komt van elk scherm een foto in die map, en met
// MAAT=1440x900 kijkt hij op een computerscherm.
const [width, height] = (process.env.MAAT || "390x844").split("x").map(Number);
test.use({ viewport: { width, height } });
const map = process.env.FOTOS;
if (map) mkdirSync(map, { recursive: true });

const leegmaken = (d: unknown): unknown => (Array.isArray(d) ? [] : d && typeof d === "object" ? Object.fromEntries(Object.entries(d).map(([k, v]) => [k, leegmaken(v)])) : d);
const vast = /^\/api\/(workspace|plan|admin\/me)$/;
const TOESTANDEN: Record<string, Aanpassing> = {
  leeg: (pad, methode) => {
    if (methode !== "GET") return undefined;
    return vast.test(pad) ? undefined : { inhoud: leegmaken(antwoord(pad, new URLSearchParams(), methode, "").inhoud) };
  },
  laden: (pad, methode) => (methode === "GET" && !vast.test(pad) ? { wacht: 60_000, inhoud: {} } : undefined),
  fout: (pad, methode) => (methode === "GET" && !vast.test(pad) ? { status: 503, inhoud: { error: "Mafix kan deze gegevens nu niet ophalen. Probeer het over een paar minuten opnieuw." } } : undefined),
};

async function controleer(page: Page, naam: string) {
  if (map) await page.screenshot({ path: `${map}/${naam}.png` });
  expect.soft(await page.evaluate(meten, undefined)).toEqual({ breder: 0, buiten: [], velden: [], bedekt: [], afgekapt: [], klein: [] });
}

for (const [toestand, aanpassing] of Object.entries(TOESTANDEN))
  test.describe(toestand, () => {
    test.use({ gegevens: toestand === "leeg" ? emptyWorkspace : undefined });
    for (const s of appSchermen)
      test(s.naam, async ({ page, naar, antwoorden, fouten }) => {
        antwoorden.aanpassing = aanpassing;
        await naar(s.pad);
        await controleer(page, `${s.naam}-${toestand}`);
        // De browser meldt zelf elk 503-antwoord; dat is hier de bedoeling.
        expect.soft(fouten.filter((f) => !f.includes("503"))).toEqual([]);
      });
  });

// Deze twee schermen verschijnen alleen bij een echt account. De testmodus
// slaat ze over, dus hier wordt alleen de opmaak nagekeken.
for (const [naam, html] of [
  ["geen-toegang", '<div class="ws-boot ws-access" role="status"><strong>Je account wacht op goedkeuring. Je krijgt een e-mail zodra je toegang hebt.</strong><button type="button" class="button primary">Uitnodiging accepteren</button><button type="button" class="button secondary">Uitloggen</button></div>'],
  ["werkruimte-fout", '<div class="ws-boot" role="status"><strong>Je werkruimte is even niet bereikbaar</strong><p>Controleer je verbinding en probeer het opnieuw.</p><button type="button" class="button secondary">Opnieuw proberen</button></div>'],
] as const)
  test("opmaak van " + naam, async ({ page, naar }) => {
    await naar("/dashboard");
    await page.locator(".app-shell").evaluate((e, h) => (e.outerHTML = h), html);
    await controleer(page, "zz-" + naam);
  });
