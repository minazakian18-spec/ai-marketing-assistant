import { appSchermen } from "../mobiel/schermen.ts";
import { expect, test } from "../mobiel/basis.ts";
import { meten } from "../mobiel/meten.ts";

// Elk scherm op elk computerformaat: niet zijwaarts schuiven, niets buiten
// beeld of over elkaar, geen fouten. De contactentabel schuift bewust in zijn
// eigen vak (naam en menu blijven staan) en kort lange namen af.
const bewust = (regel: string) => /ct-table|ct-name-btn/.test(regel);
for (const [width, height, dicht] of [[1024, 768, false], [1024, 768, true], [1280, 800, false], [1440, 900, false], [1920, 1080, false]] as const)
  test.describe(`${width}${dicht ? " menu dicht" : ""}`, () => {
    test.use({ viewport: { width, height } });
    for (const s of appSchermen)
      test(s.naam, async ({ page, context, baseURL, naar, fouten }) => {
        if (dicht) await context.addCookies([{ name: "mafix-sidebar", value: "collapsed", url: baseURL! }]);
        await naar(s.pad);
        const { breder, buiten, bedekt, afgekapt } = await page.evaluate(meten, undefined);
        expect.soft({ breder, buiten: buiten.filter((r) => !bewust(r)), bedekt, afgekapt: afgekapt.filter((r) => !bewust(r)) }).toEqual({ breder: 0, buiten: [], bedekt: [], afgekapt: [] });
        expect.soft(fouten).toEqual([]);
      });
  });
