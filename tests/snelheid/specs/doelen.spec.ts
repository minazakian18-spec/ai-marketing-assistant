import { expect, test } from "@playwright/test";
import { kwart, ronde, type Wissel } from "../wissels.ts";

// De doelen van de eigenaar, met dezelfde vaste wachttijden als de metingen in
// docs/SNELHEID_PC_VOORTGANG.md (p75 van alle wissels in twee rondes).
const DOEL = { pc: 1000, telefoon: 1500 };
for (const soort of ["pc", "telefoon"] as const)
  test("wisselen op de " + soort, async ({ browser }) => {
    test.setTimeout(240_000);
    const alles: Wissel[] = (await Promise.all([0, 1].map((nr) => ronde(browser, nr, soort)))).flatMap((r) => r.uit);
    const p75 = (s: Wissel["soort"], veld: "reactie" | "klaar" | "inp" | "cls") => kwart(alles.filter((w) => w.soort === s).map((w) => w[veld]), 0.75);
    console.log(soort, { reactie: p75("eerste", "reactie"), eerste: p75("eerste", "klaar"), terug: p75("terug", "klaar"), inp: p75("eerste", "inp") });
    for (const s of ["eerste", "terug"] as const) {
      expect(p75(s, "reactie"), "zichtbare reactie").toBeLessThanOrEqual(100);
      expect(p75(s, "inp"), "tikken en klikken").toBeLessThan(200);
      expect(Math.max(...alles.filter((w) => w.soort === s).map((w) => w.cls)), "verspringen").toBeLessThan(0.1);
    }
    expect(p75("eerste", "klaar"), "eerste keer openen").toBeLessThanOrEqual(DOEL[soort]);
    expect(p75("terug", "klaar"), "terugkeren").toBeLessThanOrEqual(300);
  });
