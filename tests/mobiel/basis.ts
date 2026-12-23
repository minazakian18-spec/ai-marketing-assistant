import { test as gewoon, expect, type Page } from "@playwright/test";
import { afschermen, open, stil, testmodus } from "./openen.ts";
import { echtAccount, type Aanpassing, type Verzoek } from "./nabootsing.ts";

type Soort = "account" | "los";
type Mijn = {
  soort: Soort;
  /** De werkruimte zelf (posts, contacten, instellingen). Standaard goed gevuld. */
  gegevens: unknown;
  /** Wat de app naar de server wilde sturen (er gaat niets echt weg). */
  verzonden: Verzoek[];
  /** Eigen antwoorden voor deze test, bijvoorbeeld een fout. */
  antwoorden: { aanpassing?: Aanpassing };
  fouten: string[];
  naar: (pad: string) => Promise<void>;
};

/** `soort: "account"` = de app met een nagemaakt account, `"los"` = zonder inloggen. */
export const test = gewoon.extend<Mijn>({
  soort: ["account", { option: true }],
  gegevens: [undefined, { option: true }],
  antwoorden: async ({}, use) => use({}),
  isMobile: async ({ browserName, viewport }, use) => use(browserName === "chromium" && !!viewport && viewport.width < 1024),
  hasTouch: async ({ viewport }, use) => use(!!viewport && viewport.width < 1024),
  verzonden: async ({ context, baseURL, soort, gegevens, antwoorden }, use) => {
    await afschermen(context, baseURL!);
    if (soort === "los") return use([]);
    await testmodus(context, baseURL!, gegevens);
    await use(await echtAccount(context, baseURL!, (pad, methode) => antwoorden.aanpassing?.(pad, methode)));
  },
  fouten: async ({ page }, use) => {
    const fouten: string[] = [];
    // WebKit meldt een vooraf geladen pagina die door doorklikken niet meer nodig is als fout.
    page.on("pageerror", (e) => !/_rsc=.* due to access control checks/.test(e.message) && fouten.push("pagina: " + e.message.slice(0, 200)));
    page.on("console", (m) => m.type() === "error" && fouten.push("console: " + m.text().slice(0, 200)));
    await use(fouten);
  },
  naar: async ({ page, verzonden, fouten }, use) => {
    void verzonden;
    void fouten;
    await stil(page);
    await use((pad) => open(page, pad));
  },
});
export { expect };

/** Is dit paneel of deze plek helemaal in beeld? */
export async function inBeeld(page: Page, selector: string) {
  const vak = await page.locator(selector).first().boundingBox();
  const { width, height } = page.viewportSize()!;
  return !!vak && vak.x >= -1 && vak.y >= -1 && vak.x + vak.width <= width + 1 && vak.y + vak.height <= height + 1;
}
