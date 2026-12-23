import { appSchermen, doorsturen, losseSchermen } from "../schermen.ts";
import { expect, test } from "../basis.ts";
import { meten } from "../meten.ts";

// Elk scherm op elk formaat: niet zijwaarts schuiven, niets buiten beeld,
// niets over elkaar, knoppen groot genoeg, velden zonder inzoomen, geen fouten.
const FORMATEN = [[320, 568], [360, 800], [390, 844], [430, 932], [844, 390], [768, 1024]] as const;

for (const [width, height] of FORMATEN) {
  for (const [soort, schermen] of [["account", appSchermen], ["los", losseSchermen]] as const) {
    test.describe(`${width}x${height} ${soort}`, () => {
      test.use({ viewport: { width, height }, soort });
      for (const s of schermen)
        test(s.naam, async ({ page, naar, fouten }) => {
          await naar(s.pad);
          const { klein, ...m } = await page.evaluate(meten, undefined);
          // De voet van de marketingsite hoort niet bij deze opdracht.
          const voet = soort === "los" ? await page.locator("footer a").allInnerTexts() : [];
          expect.soft(m, "indeling").toEqual({ breder: 0, buiten: [], velden: [], bedekt: [], afgekapt: [] });
          expect.soft(klein.filter((k) => !voet.some((v) => v && k.includes("'" + v.slice(0, 32) + "'"))), "te kleine knoppen").toEqual([]);
          expect.soft(fouten, "fouten in de console").toEqual([]);
        });
    });
  }
}

test.describe("doorsturen", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  for (const [van, naarPad] of doorsturen)
    test(van, async ({ page, naar }) => {
      await naar(van);
      await expect.poll(() => new URL(page.url()).pathname).toBe(naarPad);
    });
});
