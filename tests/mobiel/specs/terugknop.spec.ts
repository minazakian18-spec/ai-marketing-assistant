import type { Page } from "@playwright/test";
import { expect, test } from "../basis.ts";

// De terugknop van de telefoon: eerst het open paneel dicht, dan pas naar de
// vorige pagina. Nooit twee keer hoeven drukken, nooit een tik die niets doet.
test.use({ viewport: { width: 390, height: 844 } });

const balk = (page: Page) => page.getByRole("navigation", { name: "Snelmenu" });
const meer = (page: Page) => balk(page).getByRole("button", { name: /Meer/ });
const pad = (page: Page) => new URL(page.url()).pathname + new URL(page.url()).search;
const rust = (page: Page) => page.waitForTimeout(500);

test("keuze in het menu Plannen opent de pagina", async ({ page, naar }) => {
  for (const keuze of ["Instagram-post", "E-mail / nieuwsbrief", "Instagram-story"]) {
    await naar("/calendar");
    await page.locator(".cal-create button").first().tap();
    await page.getByRole("menuitem", { name: keuze }).tap();
    await expect(page).not.toHaveURL(/\/calendar/);
    await rust(page);
    await page.goBack();
    await expect(page).toHaveURL(/\/calendar$/);
    await expect(page.locator(".cal-main")).toBeVisible();
  }
});

test("zoekresultaat in Meer opent de pagina en terug gaat naar waar je was", async ({ page, naar }) => {
  await naar("/reviews");
  await balk(page).getByRole("link", { name: /Dashboard/ }).tap();
  await expect(page).toHaveURL(/dashboard/);
  for (const [woord, adres] of [["advertentie-ideeën", /ads\?tab=ideas/], ["Alles in één keer", /studio\?tab=in-een/], ["factuur", /facturatie/]] as const) {
    await meer(page).tap();
    await page.getByPlaceholder("Zoek een pagina of instelling").fill(woord);
    await page.locator(".mb-more-results a").first().tap();
    await expect(page).toHaveURL(adres);
    await expect(page.locator(".mb-more")).toBeHidden();
    await rust(page);
    await page.goBack();
    await expect(page).toHaveURL(/dashboard/);
    await rust(page);
  }
  await page.goBack();
  await expect(page).toHaveURL(/reviews/);
});

test("paneel met een knop sluiten kost daarna geen extra druk op terug", async ({ page, naar }) => {
  await naar("/dashboard");
  await balk(page).getByRole("link", { name: /Reviews/ }).tap();
  await expect(page).toHaveURL(/reviews/);
  for (let i = 0; i < 3; i++) {
    await meer(page).tap();
    await page.locator(".mb-more").getByRole("button", { name: "Sluiten" }).tap();
    await expect(page.locator(".mb-more")).toBeHidden();
  }
  await page.goBack();
  await expect(page).toHaveURL(/dashboard/);
  await rust(page);
  expect(pad(page)).toBe("/dashboard");
});

test("koppeling vanuit een paneel: één keer terug is de pagina, nog een keer de vorige", async ({ page, naar }) => {
  await naar("/dashboard");
  await meer(page).tap();
  await page.locator('.mb-more-links a[href="/calendar"]').first().tap();
  await expect(page).toHaveURL(/calendar/);
  await page.locator(".ag-day button").first().tap();
  await page.locator(".cal-panel a").first().tap();
  await expect(page).not.toHaveURL(/calendar$/);
  await rust(page);
  await page.goBack();
  await expect(page).toHaveURL(/calendar$/);
  await expect(page.locator(".cal-main")).toBeVisible();
  await rust(page);
  await page.goBack();
  await expect(page).toHaveURL(/dashboard/);
});

test("in de stappen gaat terug één stap terug", async ({ page, naar }) => {
  await naar("/studio");
  await balk(page).getByRole("link", { name: /Dashboard/ }).tap();
  await expect(page).toHaveURL(/dashboard/);
  await page.evaluate(() => (window as unknown as { next: { router: { push: (u: string) => void } } }).next.router.push("/studio/maken"));
  // Eerst het korte merkprofiel; ook daar gaat terug één stap terug.
  const stap = page.locator(".pw-stepnr");
  const volgende = page.locator(".pw-nav .pw-next");
  await page.getByRole("button", { name: "Restaurant" }).or(page.getByRole("radio", { name: "Restaurant" })).first().tap();
  await expect(stap).toContainText("stap 2");
  await rust(page);
  await page.goBack();
  await expect(stap).toContainText("stap 1");
  await expect(page.locator(".pw input").first()).not.toHaveValue("");
  await volgende.tap();
  await expect(stap).toContainText("stap 2");
  await volgende.tap();
  await expect(stap).toContainText("stap 3");
  await page.locator(".pw [role=radio]").first().tap();
  await expect(stap).toContainText("stap 4");
  await rust(page);
  await volgende.tap();
  await page.locator(".pw-card").first().tap();
  await expect(page.locator(".pw-photo")).toBeVisible();
  await page.getByRole("button", { name: /Zonder foto verder|Volgende/ }).tap();
  await expect(page.locator(".pw-stepnr")).toContainText("3");
  await page.goBack();
  await expect(page.locator(".pw-photo")).toBeVisible();
  await page.goBack();
  await expect(page.locator(".pw-card").first()).toBeVisible();
  await expect(page).toHaveURL(/studio\/maken/);
  await rust(page);
  await page.goBack();
  await expect(page).toHaveURL(/dashboard/);
});

test("getypte tekst verdwijnt niet zomaar", async ({ page, naar }) => {
  let vragen = 0;
  let weggooien = false;
  page.on("dialog", (d) => {
    vragen++;
    void (weggooien ? d.accept() : d.dismiss());
  });
  await naar("/dashboard");
  await balk(page).getByRole("link", { name: /Reviews/ }).tap();
  await page.locator('.ws-tabs a[href*="inbox"]').first().tap();
  await page.getByRole("button", { name: "Aanpassen" }).first().tap();
  const veld = page.locator(".rvl-compose textarea").first();
  await veld.fill("Mijn eigen antwoord");
  await rust(page); // niemand drukt binnen een paar milliseconden na het typen
  await page.goBack();
  await expect.poll(() => vragen).toBe(1);
  await expect(veld).toHaveValue("Mijn eigen antwoord");
  await rust(page);
  weggooien = true;
  await page.goBack();
  await expect.poll(() => vragen).toBe(2);
  await expect(page.locator(".rvl-compose textarea")).toHaveCount(0);

  weggooien = false;
  await naar("/contacten");
  await page.getByRole("button", { name: "Contact toevoegen" }).first().tap();
  const naam = page.locator("dialog[open] input").first();
  await naam.fill("Anna");
  await rust(page);
  await page.goBack();
  await expect.poll(() => vragen).toBe(3);
  await expect(naam).toHaveValue("Anna");
  weggooien = true;
  await page.goBack();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(page).toHaveURL(/contacten/);
});

test("nieuwe e-mail sluit niet tijdens het versturen", async ({ page, naar }) => {
  await naar("/inbox");
  await page.getByRole("button", { name: "Nieuwe e-mail" }).first().tap();
  await page.route("**/api/inbox/gmail/send", async (r) => {
    await new Promise((klaar) => setTimeout(klaar, 1500));
    await r.fulfill({ status: 502, contentType: "application/json", body: JSON.stringify({ error: "Gmail weigerde het bericht." }) });
  });
  const venster = page.locator(".ib-compose[role=dialog]");
  await venster.locator('input[type="email"]').fill("gast@voorbeeld.test");
  await venster.locator("input").nth(1).fill("Reservering");
  await venster.locator("textarea").fill("Tot vrijdag");
  await venster.getByRole("button", { name: "Versturen" }).tap();
  await page.goBack();
  await expect(venster.getByRole("alert")).toBeVisible();
  await expect(venster.locator("textarea")).toHaveValue("Tot vrijdag");
});

test("draaien naar de telefoonindeling met een open paneel", async ({ page, naar }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  await naar("/library");
  await page.getByRole("button", { name: /Nieuw album|Album/ }).first().click();
  await expect(page.locator("dialog[open]")).toBeVisible();
  await page.setViewportSize({ width: 820, height: 1180 });
  await rust(page);
  await page.goBack();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(page).toHaveURL(/library/);
});
