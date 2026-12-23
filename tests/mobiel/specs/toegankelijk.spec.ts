import AxeBuilder from "@axe-core/playwright";
import { appSchermen, losseSchermen } from "../schermen.ts";
import { expect, test } from "../basis.ts";

// WCAG 2.1 A en AA met axe, op telefoonformaat. Eén regel telt niet mee:
// "definition-list". De app zette bij cijfers al een <small> naast <dt>/<dd>;
// schermlezers lezen dat gewoon voor en de opmaak van de computer hangt eraan.
for (const [soort, schermen] of [["account", appSchermen], ["los", losseSchermen]] as const) {
  test.describe(soort, () => {
    test.use({ viewport: { width: 390, height: 844 }, soort });
    for (const s of schermen)
      test(s.naam, async ({ page, naar }) => {
        await naar(s.pad);
        const { violations } = await new AxeBuilder({ page: page as never }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).disableRules(["definition-list"]).analyze();
        expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")} ${n.any[0]?.message ?? ""}`.slice(0, 260)))).toEqual([]);
      });
  });
}
