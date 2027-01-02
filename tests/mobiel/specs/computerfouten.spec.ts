import type { Page } from "@playwright/test";
import { expect, test } from "../basis.ts";

// Kleine fouten die op de computer zaten en hersteld zijn.
test.use({ viewport: { width: 1440, height: 900 } });

const stijl = (page: Page, waar: string, wat: string) => page.locator(waar).first().evaluate((e, w) => getComputedStyle(e).getPropertyValue(w), wat);
const helder = (kleur: string) => {
  const [r, g, b] = kleur.match(/[\d.]+/g)!.map(Number);
  return (r * 299 + g * 587 + b * 114) / 1000;
};

test("het actieve tabblad heeft een zichtbare lijn", async ({ page, naar }) => {
  for (const pad of ["/studio?tab=alles", "/reviews?tab=inbox", "/email", "/inzichten"]) {
    await naar(pad);
    const [actief, ander] = ['.ws-tabs a[aria-current="page"]', ".ws-tabs a:not([aria-current])"];
    expect(await stijl(page, actief, "border-bottom-color"), pad).not.toMatch(/, 0\)$|transparent/);
    expect(await stijl(page, ander, "border-bottom-color"), pad).toMatch(/, 0\)$|transparent/);
  }
});

test("zoeken met gewone woorden vindt de instellingen", async ({ page, naar }) => {
  await naar("/dashboard");
  const veld = page.locator(".topbar input").first();
  for (const [woord, naam] of [["factuur", /facturatie/i], ["opzeggen", /facturatie/i], ["btw", /bedrijf/i]] as const) {
    await veld.fill(woord);
    await expect(page.getByRole("option", { name: naam }).first()).toBeVisible();
  }
});

test("de titel volgt het gekozen soort bericht en de tekst is leesbaar", async ({ page, naar }) => {
  await naar("/studio/maken?type=Story");
  const titel = page.locator("main h1").first();
  await expect(titel).toHaveText("Instagram-story");
  await expect(page.locator("main")).not.toContainText("&apos;");
  const soort = (naam: string) => page.locator('[role="radio"]').filter({ hasText: naam }).first();
  await soort("Eén beeld met caption").click();
  await expect(titel).toHaveText("Instagram-post");
  await soort("Verticaal beeld").click();
  await expect(titel).toHaveText("Instagram-story");
});

test("Beantwoord met Mafix: de stappen hebben een nummer", async ({ page, naar }) => {
  await naar("/reviews?tab=inbox");
  await page.getByRole("button", { name: /Beantwoord met Mafix/ }).first().click();
  expect(await stijl(page, ".rvb-steps li", "list-style-type")).toBe("decimal");
});

test("vensters zijn donker in het donkere thema", async ({ page, naar }) => {
  await naar("/contacten");
  await page.getByRole("button", { name: "Contact toevoegen" }).first().click();
  expect(await stijl(page, "dialog[open]", "filter")).toBe("none");
  await page.evaluate(() => (document.getElementById("mafix-theme")!.dataset.themeFlag = "donker"));
  expect(await stijl(page, "dialog[open]", "filter")).toContain("invert");
});

test("voorbeeld van een story is leesbaar", async ({ page, naar }) => {
  await naar("/studio?tab=in-een");
  const verder = page.locator(".mr-nav .pw-next");
  await verder.click();
  // De vaste voorbeelden: wit op rood, ook de kleine regel.
  for (const s of ["b", "strong", "small"]) expect(helder(await stijl(page, ".mr-ex.is-aanbieding .mr-ex-text " + s, "color"))).toBeGreaterThan(200);
  await page.getByRole("radio", { name: /Sfeer/ }).click();
  await page.locator(".mr-fields textarea").first().fill("Kerstmenu met zes gangen");
  await verder.click();
  // De naam boven de story staat op de foto; de tekst zelf zit in het beeld.
  await expect(page.locator(".mr-card .pv-story header strong").first()).toBeAttached();
  expect(helder(await stijl(page, ".mr-card .pv-story header strong", "color"))).toBeGreaterThan(200);
});

test("carrousel: de kop krijgt de gekozen kleur", async ({ page, naar }) => {
  await naar("/studio/maken?type=Carousel&brief=Truffelpasta");
  await page.getByRole("button", { name: /Maak|Genereer/ }).last().click();
  await expect(page.locator(".cr-text strong").first()).toBeVisible();
  expect(await stijl(page, ".cr-text strong", "color")).toBe(await stijl(page, ".cr-text", "color"));
});

test("Nieuwe e-mail begint opnieuw, ook tijdens de stappen", async ({ page, naar }) => {
  await naar("/email?tab=assist");
  await page.locator(".pw-card").first().click();
  await expect(page.locator(".pw-stepnr")).toContainText("Stap 2");
  await page.waitForTimeout(1200); // het concept is dan bewaard
  await page.getByRole("link", { name: "Nieuwe e-mail" }).click();
  await expect(page.locator(".pw-stepnr")).toContainText("Stap 1");
  await expect(page.locator('.pw-card[aria-checked="true"]')).toHaveCount(0);
});

test("AI-tegoed: het balkje toont wat over is", async ({ page, naar }) => {
  await naar("/account/ai");
  const meter = page.getByRole("meter", { name: "Credits over" });
  const [over, totaal] = await Promise.all(["aria-valuenow", "aria-valuemax"].map(async (a) => Number(await meter.getAttribute(a))));
  await expect(page.locator(".ai-credits-big")).toHaveText(new Intl.NumberFormat("nl-NL").format(over));
  expect(await meter.locator("span").evaluate((e) => (e as HTMLElement).style.width)).toBe(Math.round((over / totaal) * 100) + "%");
});
