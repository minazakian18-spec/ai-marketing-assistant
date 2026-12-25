import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { appSchermen } from "../mobiel/schermen.ts";
import { expect, test } from "../mobiel/basis.ts";

// Alleen met het toetsenbord: je ziet altijd waar je bent, en axe vindt niets.
test.describe("leesbaar (axe)", () => {
  for (const thema of ["licht", "donker", "paars"])
    for (const s of appSchermen)
      test(`${thema} ${s.naam}`, async ({ page, context, baseURL, naar }) => {
        await context.addCookies([{ name: "mafix-theme", value: thema, url: baseURL! }]);
        await naar(s.pad);
        const { violations } = await new AxeBuilder({ page: page as never }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).disableRules(["definition-list"]).analyze();
        expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")} ${n.any[0]?.message ?? ""}`.slice(0, 260)))).toEqual([]);
      });
});

/** Beschrijft waar de focus staat en of je dat ziet. */
const plek = (page: Page) =>
  page.evaluate(() => {
    const e = document.activeElement as HTMLElement | null;
    if (!e || e === document.body) return null;
    const beeld = (x: Element | null) => { if (!x) return ""; const s = getComputedStyle(x); return [s.outlineStyle === "none" ? "" : s.outlineWidth + s.outlineColor, s.boxShadow, s.borderColor, s.backgroundColor].join("|"); };
    const stand = () => [beeld(e), beeld(e.parentElement), beeld(e.closest("label"))].join("#") + (e.nextElementSibling ? beeld(e.nextElementSibling) : "");
    const met = stand();
    const r = e.getBoundingClientRect();
    e.blur();
    const zonder = stand();
    e.focus({ focusVisible: true } as FocusOptions);
    return { naam: `${e.tagName.toLowerCase()}.${String(e.className).split(" ").slice(0, 2).join(".")} '${(e.getAttribute("aria-label") || e.innerText || "").trim().slice(0, 30)}'`, zichtbaar: met !== zonder, inBeeld: r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth };
  });

test.describe("tabben", () => {
  test.skip(({ browserName }) => browserName === "webkit", "Safari slaat met Tab standaard links en knoppen over (instelling van de gebruiker).");
  for (const s of appSchermen)
    test(s.naam, async ({ page, naar }) => {
      await naar(s.pad);
      await page.addStyleTag({ content: "*, ::before, ::after { transition: none !important }" });
      const fout = new Set<string>();
      for (let i = 0; i < 45; i++) {
        await page.keyboard.press("Tab");
        const p = await plek(page);
        if (!p) break;
        if (!p.zichtbaar) fout.add("geen focusrand: " + p.naam);
        if (!p.inBeeld) fout.add("buiten beeld: " + p.naam);
      }
      expect([...fout]).toEqual([]);
    });
});
