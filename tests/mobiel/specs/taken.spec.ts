import type { Page } from "@playwright/test";
import { expect, inBeeld, test } from "../basis.ts";
import { antwoord } from "../nabootsing.ts";

// De zes taken uit de opdracht, met één duim op een gewone telefoon.
// Versturen, plaatsen en opslaan wordt afgevangen; de test kijkt of het
// verzoek goed zou zijn vertrokken.
test.use({ viewport: { width: 390, height: 844 } });

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const meer = (page: Page) => page.getByRole("navigation", { name: "Snelmenu" }).getByRole("button", { name: /Meer/ });

test("1. via Meer naar elk onderdeel", async ({ page, naar, fouten }) => {
  test.setTimeout(120_000);
  await naar("/dashboard");
  await meer(page).tap();
  const links = page.locator(".mb-more-links a");
  await expect(links.first()).toBeVisible();
  const adressen = await links.evaluateAll((l) => l.map((a) => a.getAttribute("href")!));
  expect(adressen.length).toBeGreaterThan(10);
  await page.getByRole("button", { name: "Sluiten" }).tap();
  for (const adres of adressen) {
    await meer(page).tap();
    await page.locator(`.mb-more-links a[href="${adres}"]`).first().tap();
    await page.waitForURL((u) => u.pathname === new URL(adres, "http://x").pathname);
    await expect(page.locator(".mb-more")).toBeHidden();
    await expect(page.locator("main")).toBeVisible();
  }
  expect(fouten).toEqual([]);
});

test("Meer: zoeken en sluiten met de terugknop", async ({ page, naar }) => {
  await naar("/reviews");
  await meer(page).tap();
  await page.getByPlaceholder("Zoek een pagina of instelling").fill("facturatie");
  await expect(page.locator(".mb-more-results a").first()).toBeVisible();
  await page.goBack();
  await expect(page.locator(".mb-more")).toBeHidden();
  expect(new URL(page.url()).pathname).toBe("/reviews");
});

test("2. bericht maken met een foto en inplannen", async ({ page, naar, verzonden }) => {
  await naar("/studio/maken?mode=geavanceerd");
  await page.locator("#ig-prompt").fill("Truffelpasta, alleen deze week");
  await page.locator("input[type=file]").first().setInputFiles({ name: "pasta.png", mimeType: "image/png", buffer: png });
  await page.locator(".cs-go").tap();
  const datum = page.locator("#ig-date");
  await datum.scrollIntoViewIfNeeded();
  await datum.fill("2026-12-20T17:30");
  await page.getByRole("button", { name: /Goedkeuren|Inplannen/ }).first().tap();
  const bewaard = () => page.evaluate(() => localStorage.getItem("marketing-ai.workspace.v1") || "");
  const gepland = new Date("2026-12-20T17:30:00+01:00").toISOString().slice(0, 16);
  await expect.poll(async () => { const w = await bewaard(); return w.includes("Truffelpasta, alleen deze week") && (w.includes(gepland) || w.includes("2026-12-20T17:30")); }).toBe(true);
  expect(verzonden.some((v) => v.pad.startsWith("/api/generate/"))).toBe(true);
  expect(verzonden.filter((v) => /publish/.test(v.pad) && v.methode !== "GET")).toEqual([]);
  // Het staat daarna ook echt in de kalender.
  await naar("/calendar");
  await expect(page.locator(".ag-day").getByText(/Truffelpasta, alleen deze week|Verse truffelpasta/).first()).toBeVisible();
});

test("3. gesprek openen en antwoorden, daarna terug op dezelfde plek", async ({ page, naar, verzonden }) => {
  await naar("/inbox");
  const lijst = page.locator(".ib-items");
  await lijst.evaluate((e) => (e.scrollTop = 260));
  const plek = await lijst.evaluate((e) => e.scrollTop);
  const rij = page.locator(".ib-item").nth(6);
  const naam = await rij.locator("strong").innerText();
  await rij.tap();
  const veld = page.locator(".ib-compose-box textarea");
  await expect(veld).toBeVisible();
  await expect(page.locator(".ib-thread, .ib-main").getByText(naam).first()).toBeVisible();
  await veld.tap();
  await veld.fill("Dat kan! Tot zaterdag om 19.00 uur.");
  // Het toetsenbord haalt ongeveer 340 pixels weg.
  await page.setViewportSize({ width: 390, height: 504 });
  await page.waitForTimeout(300);
  expect(await inBeeld(page, ".ib-compose-box textarea")).toBe(true);
  expect(await inBeeld(page, ".composer-send")).toBe(true);
  await page.locator(".composer-send").tap();
  await expect.poll(() => verzonden.filter((v) => v.methode === "POST" && v.inhoud.includes("Tot zaterdag")).length).toBe(1);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goBack();
  await expect(rij).toBeVisible();
  expect(Math.abs((await lijst.evaluate((e) => e.scrollTop)) - plek)).toBeLessThan(90);
});

test("4. review beantwoorden", async ({ page, naar, verzonden }) => {
  await naar("/reviews?tab=inbox");
  await page.getByRole("button", { name: "Aanpassen" }).first().tap();
  const veld = page.locator(".rvl-card textarea, .rvl-compose textarea, main textarea").first();
  await veld.fill("Dank je wel voor je mooie review. Tot de volgende keer!");
  await page.getByRole("button", { name: /^(Plaatsen|Bijwerken)$/ }).first().tap();
  await expect.poll(() => verzonden.filter((v) => v.methode !== "GET" && v.inhoud.includes("Tot de volgende keer")).length).toBe(1);
});

test("5. e-mail opstellen en het voorbeeld bekijken", async ({ page, naar }) => {
  await naar("/email?tab=assist&campaign=mail-1");
  const onderwerp = page.locator('main input[type="text"], main input:not([type])').first();
  await onderwerp.fill("Ons kerstmenu staat klaar");
  await page.getByRole("button", { name: "Voorbeeld" }).tap();
  await expect(page.getByText("Ons kerstmenu staat klaar").first()).toBeVisible();
  await page.getByRole("button", { name: "Bewerken" }).tap();
  await expect(onderwerp).toHaveValue("Ons kerstmenu staat klaar");
});

test("6. instelling wijzigen en opslaan", async ({ page, naar }) => {
  await naar("/account/bedrijf");
  const opslaan = page.getByRole("button", { name: "Opslaan" });
  await expect(opslaan).toBeDisabled();
  const veld = page.locator("main form input").first();
  await veld.fill("Ristorante Da Giovanni Utrecht");
  await opslaan.tap();
  await expect(opslaan).toBeDisabled();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("marketing-ai.workspace.v1") || "")).toContain("Da Giovanni Utrecht");
});

test("draaien van het scherm bewaart de tekst", async ({ page, naar }) => {
  await naar("/studio/maken?mode=geavanceerd");
  await page.locator("#ig-prompt").fill("Deze tekst moet blijven staan");
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(300);
  await expect(page.locator("#ig-prompt")).toHaveValue("Deze tekst moet blijven staan");
});

test("Mafix Agent: typen, antwoord zien en sluiten", async ({ page, naar }) => {
  await naar("/dashboard");
  await page.getByRole("link", { name: "Vraag Mafix" }).tap();
  const veld = page.locator(".mx-agent textarea");
  await veld.fill("Wat moet ik vandaag doen?");
  await page.locator(".mx-agent-send").tap();
  await expect(page.locator(".mx-agent").getByText("Wat moet ik vandaag doen?").first()).toBeInViewport();
  expect(await inBeeld(page, ".mx-agent textarea")).toBe(true);
  await page.goBack();
  await expect(page).toHaveURL(/dashboard/);
});

test("kalender: item verplaatsen zonder slepen", async ({ page, naar }) => {
  await naar("/calendar");
  await page.locator(".ag-day button").first().tap();
  await expect(page.locator(".cal-panel")).toBeVisible();
  await page.getByRole("button", { name: "Verplaatsen" }).tap();
  await expect(page.locator('.cal-panel input[type="date"], .cal-panel input[type="datetime-local"]').first()).toBeInViewport();
  await page.goBack();
  await expect(page.locator(".cal-panel")).toBeHidden();
  await expect(page).toHaveURL(/calendar/);
});

for (const [knop, dienst, buiten] of [
  ["Google-account", "Google", "https://accounts.google.com/o/oauth2/v2/auth?test=1"],
  ["Instagram", "Meta", "https://www.instagram.com/oauth/authorize?test=1"],
] as const)
  test(`koppelen met ${dienst}: zelfde tabblad en weer terug`, async ({ page, context, naar, antwoorden }) => {
    // De echte inlogpagina wordt nagedaan; de koppeling zelf wordt niet gebruikt.
    await context.route(buiten.split("?")[0] + "**", (r) => r.fulfill({ contentType: "text/html", body: "<h1>Inlogpagina</h1>" }));
    antwoorden.aanpassing = (pad, methode) => {
      if (pad === "/api/integrations" && methode === "GET") return { inhoud: { scope: "test", connections: [] } };
      if (/\/status$/.test(pad)) return { inhoud: { ...(antwoord(pad, new URLSearchParams(), methode, "").inhoud as object), status: "disconnected", connected: false } };
      if (methode === "POST" && pad.startsWith("/api/integrations")) return { inhoud: { url: buiten } };
      return undefined;
    };
    await naar("/account/integraties");
    const rij = page.locator(".int-row").filter({ has: page.getByText(knop, { exact: true }) }).first();
    await rij.getByRole("button", { name: /Koppelen|Verbinden|Doorgaan/ }).first().tap();
    await expect(page.getByRole("heading", { name: "Inlogpagina" })).toBeVisible();
    expect(context.pages()).toHaveLength(1);
    await page.goBack();
    await expect(page).toHaveURL(/integraties/);
    await expect(page.locator(".int-row").first()).toBeVisible();
  });
