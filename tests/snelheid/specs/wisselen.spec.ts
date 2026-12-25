import { expect, test, type Page } from "@playwright/test";
import { inloggen } from "../inloggen.ts";

// Snel klikken, terug en vooruit, traag en even geen internet.
const menu = (page: Page, href: string) => page.locator(`#main-sidebar a[href="${href}"]`).last();
// Echt aangekomen: het laadscherm draagt dezelfde titel.
const kop = async (page: Page, tekst: string) => {
  await expect(page.locator("main h1:visible").first()).toHaveText(tekst);
  await expect(page.locator("[data-laadscherm]")).toHaveCount(0);
};
test.beforeEach(async ({ page, context, baseURL }) => {
  await inloggen(context, baseURL!, "een");
  await page.goto("/contacten");
  await kop(page, "Contacten");
});

test("snel achter elkaar klikken: het laatst gekozen scherm verschijnt en blijft", async ({ page }) => {
  // Meteen na het openen, dus nog niets vooraf geladen.
  for (const href of ["/inbox", "/calendar", "/reviews", "/seo", "/library"]) await menu(page, href).click({ noWaitAfter: true });
  await kop(page, "Bibliotheek");
  await page.waitForTimeout(2500);
  await kop(page, "Bibliotheek");
  await expect(page).toHaveURL(/\/library$/);
  await expect(menu(page, "/library")).toHaveAttribute("aria-current", "page");
  await expect(page.locator("#main-sidebar a[aria-current='page']")).toHaveCount(1);
  await expect(page.locator("main h1:visible")).toHaveCount(1);
});

test("terug en vooruit, ook snel achter elkaar en midden in een wissel", async ({ page }) => {
  await menu(page, "/inbox").click();
  await kop(page, "Inbox");
  await menu(page, "/library").click();
  await kop(page, "Bibliotheek");
  await page.goBack();
  await kop(page, "Inbox");
  await page.goBack();
  await kop(page, "Contacten");
  await page.goForward();
  await page.goForward();
  await kop(page, "Bibliotheek");
  await menu(page, "/seo").click({ noWaitAfter: true });
  await page.goBack().catch(() => {});
  await page.waitForTimeout(1500);
  // Adres, menu en pagina horen altijd bij elkaar.
  const pad = new URL(page.url()).pathname;
  await expect(menu(page, pad)).toHaveAttribute("aria-current", "page");
  await expect(page.locator("[data-laadscherm]")).toHaveCount(0);
});

test("trage server: menu en laadscherm reageren meteen, met de titel van de nieuwe pagina", async ({ page }) => {
  await page.route(/_rsc=/, async (r) => { await new Promise((ok) => setTimeout(ok, 1500)); await r.continue().catch(() => {}); });
  await menu(page, "/library").click({ noWaitAfter: true });
  await expect(menu(page, "/library")).toHaveAttribute("aria-current", "page", { timeout: 300 });
  await expect(page.locator("main h1:visible").first()).toHaveText("Bibliotheek", { timeout: 500 });
  await expect(page.locator("[data-laadscherm]")).toHaveCount(0, { timeout: 6000 });
  await kop(page, "Bibliotheek");
});

test("even geen internet: getypte tekst blijft, en daarna werkt alles weer", async ({ page, context }) => {
  await menu(page, "/inbox").click();
  await page.locator(".ib-item").first().click();
  const veld = page.locator("main textarea").first();
  await veld.fill("Half antwoord");
  await context.setOffline(true);
  await page.locator(".ib-item").nth(1).click();
  await page.waitForTimeout(800);
  await page.locator(".ib-item").first().click();
  await expect(veld).toHaveValue("Half antwoord");
  await context.setOffline(false);
  await menu(page, "/reviews").click();
  await kop(page, "Reviews");
  await menu(page, "/inbox").click();
  await page.locator(".ib-item").first().click();
  await expect(veld).toHaveValue("Half antwoord");
});
