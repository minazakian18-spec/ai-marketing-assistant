import type { Page } from "@playwright/test";
import { expect, test } from "../mobiel/basis.ts";

// De zes hoofdtaken met muis en toetsenbord. Versturen, plaatsen en opslaan
// wordt afgevangen; de test kijkt of het verzoek goed zou zijn vertrokken.
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const bewaard = (page: Page) => page.evaluate(() => localStorage.getItem("marketing-ai.workspace.v1") || "");

test("1. post maken met een foto en inplannen", async ({ page, naar, verzonden, fouten }) => {
  await naar("/studio/maken?mode=geavanceerd");
  await page.locator("#ig-prompt").fill("Truffelpasta, alleen deze week");
  await page.locator("input[type=file]").first().setInputFiles({ name: "pasta.png", mimeType: "image/png", buffer: png });
  await page.locator(".cs-go").click();
  await page.locator("#ig-date").fill("2026-12-20T17:30");
  await page.getByRole("button", { name: /Goedkeuren|Inplannen/ }).first().click();
  const gepland = new Date("2026-12-20T17:30:00+01:00").toISOString().slice(0, 16);
  await expect.poll(async () => { const w = await bewaard(page); return w.includes("Truffelpasta, alleen deze week") && (w.includes(gepland) || w.includes("2026-12-20T17:30")); }).toBe(true);
  expect(verzonden.filter((v) => /publish/.test(v.pad) && v.methode !== "GET")).toEqual([]);
  expect(fouten).toEqual([]);
});

test("2. gesprek beantwoorden met het toetsenbord", async ({ page, naar, verzonden }) => {
  await naar("/inbox");
  await page.locator(".ib-item").first().focus();
  await page.keyboard.press("Enter");
  const veld = page.locator(".ib-compose-box textarea");
  await expect(veld).toBeVisible();
  await veld.fill("Dat kan! Tot zaterdag om 19.00 uur.");
  await page.locator(".composer-send").focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => verzonden.filter((v) => v.methode === "POST" && v.inhoud.includes("Tot zaterdag")).length).toBe(1);
  // Lijst en gesprek staan naast elkaar: de lijst is er nog.
  await expect(page.locator(".ib-item").first()).toBeInViewport();
});

test("3. review beantwoorden", async ({ page, naar, verzonden }) => {
  await naar("/reviews?tab=inbox");
  await page.getByRole("button", { name: "Aanpassen" }).first().click();
  await page.locator(".rvl-card textarea, .rvl-compose textarea, main textarea").first().fill("Dank je wel voor je mooie review. Tot de volgende keer!");
  await page.getByRole("button", { name: /^(Plaatsen|Bijwerken)$/ }).first().click();
  await expect.poll(() => verzonden.filter((v) => v.methode !== "GET" && v.inhoud.includes("Tot de volgende keer")).length).toBe(1);
});

test("4. e-mail opstellen en het voorbeeld bekijken", async ({ page, naar, verzonden }) => {
  await naar("/email?tab=assist&campaign=mail-1");
  const onderwerp = page.locator('main input[type="text"], main input:not([type])').first();
  await onderwerp.fill("Ons kerstmenu staat klaar");
  await expect(page.locator("main")).toContainText("Ons kerstmenu staat klaar");
  await expect.poll(() => bewaard(page)).toContain("Ons kerstmenu staat klaar");
  expect(verzonden.filter((v) => /send|test/.test(v.pad) && v.methode !== "GET")).toEqual([]);
});

test("5. afspraak verplaatsen door te slepen", async ({ page, naar }) => {
  await naar("/calendar");
  const chip = page.locator('.cal-chip[draggable="true"]').filter({ hasText: "Zondag live" }).first();
  const naam = (await chip.locator("span").innerText()).trim();
  const doel = page.locator(".mg-cell").filter({ has: page.getByRole("button", { name: "Plannen op woensdag 30 december" }) });
  page.on("dialog", (d) => d.accept());
  await chip.dragTo(doel.locator(".mg-cell-head"), { targetPosition: { x: 50, y: 10 } });
  // Vraagt de app om bevestiging, dan is dat goed: klik door.
  const ja = page.getByRole("button", { name: /^(Verplaatsen|Verplaats|Bevestigen|Ja.*)$/ });
  if (await ja.first().isVisible().catch(() => false)) await ja.first().click();
  await expect(doel.locator(".cal-chip").filter({ hasText: naam })).toBeVisible();
});

test("6. instelling opslaan met Enter", async ({ page, naar }) => {
  await naar("/account/bedrijf");
  const opslaan = page.getByRole("button", { name: "Opslaan" });
  await expect(opslaan).toBeDisabled();
  await page.locator("main form input").first().fill("Ristorante Da Giovanni Utrecht");
  await page.keyboard.press("Enter");
  await expect.poll(() => bewaard(page)).toContain("Da Giovanni Utrecht");
  await expect(opslaan).toBeDisabled();
});

test("niet opgeslagen werk: weggaan vraagt eerst", async ({ page, naar }) => {
  await naar("/account/bedrijf");
  await page.locator("main form input").first().fill("Half ingevuld");
  const vragen: string[] = [];
  page.once("dialog", (d) => (vragen.push(d.message()), d.dismiss()));
  await page.getByRole("navigation", { name: "Hoofdnavigatie" }).getByRole("link", { name: "Dashboard" }).click();
  expect(vragen).toHaveLength(1);
  await expect(page).toHaveURL(/account\/bedrijf/);
  await expect(page.locator("main form input").first()).toHaveValue("Half ingevuld");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("navigation", { name: "Hoofdnavigatie" }).getByRole("link", { name: "Dashboard" }).click();
  await expect(page).toHaveURL(/dashboard/);
});

test("Escape sluit een venster en de focus gaat terug naar de knop", async ({ page, naar }) => {
  await naar("/contacten");
  const knop = page.getByRole("button", { name: "Contact toevoegen" });
  await knop.focus();
  await page.keyboard.press("Enter");
  const venster = page.getByRole("dialog");
  await expect(venster).toBeVisible();
  // De focus blijft in het venster, ook na veel keer Tab.
  for (let i = 0; i < 30; i++) await page.keyboard.press("Tab");
  expect(await venster.evaluate((v) => v.contains(document.activeElement) || document.activeElement === document.body)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(venster).toBeHidden();
  await expect(knop).toBeFocused();
});

for (const [pad, bron] of [["/reviews", "/api/reviews/all"], ["/beheer", "/api/admin/workspaces"], ["/seo", "/api/seo/sites"], ["/inzichten", "/api/insights"], ["/account/facturatie", "/api/billing"], ["/social", "/api/social/insights"], ["/account/team", "/api/workspaces"], ["/account/integraties", "/api/integrations"]] as const)
  test("laadfout met Opnieuw proberen: " + pad, async ({ page, naar, antwoorden }) => {
    let stuk = true;
    antwoorden.aanpassing = (p, methode) => (stuk && methode === "GET" && (p === bron || (pad === "/reviews" && p === "/api/integrations/google_business/status")) ? { status: 503, inhoud: { error: "Mafix kan deze gegevens nu niet ophalen." } } : undefined);
    await naar(pad);
    const knop = page.locator("main").getByRole("button", { name: "Opnieuw proberen" });
    await expect(knop.first()).toBeVisible();
    await expect(page.locator("main")).toContainText("Mafix kan deze gegevens nu niet ophalen.");
    await expect(page.locator("main").getByText("Laden…", { exact: true }).filter({ visible: true })).toHaveCount(0);
    stuk = false;
    await knop.first().click();
    await expect(knop).toHaveCount(0);
    await expect(page.locator("main")).not.toContainText("Mafix kan deze gegevens nu niet ophalen.");
  });

test("snel klikken, terug en vooruit", async ({ page, naar, fouten }) => {
  await naar("/dashboard");
  const menu = page.getByRole("navigation", { name: "Hoofdnavigatie" });
  for (const naam of ["Contacten", "Reviews", "SEO Intelligence", "Inzichten", "Brand Hub", "Contentkalender"]) await menu.getByRole("link", { name: naam }).click({ noWaitAfter: true });
  await expect(page).toHaveURL(/calendar/);
  await expect(page.getByRole("heading", { level: 1 }).filter({ visible: true })).toHaveText(/Contentkalender/);
  await expect(menu.getByRole("link", { name: "Contentkalender" })).toHaveAttribute("aria-current", "page");
  await naar("/contacten");
  await menu.getByRole("link", { name: "Reviews" }).click();
  await expect(page).toHaveURL(/reviews/);
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1 }).filter({ visible: true })).toHaveText(/Contacten/);
  await page.goForward();
  await expect(page.getByRole("heading", { level: 1 }).filter({ visible: true })).toHaveText(/Reviews/);
  expect(fouten).toEqual([]);
});

test("server even weg: duidelijke melding, daarna werkt het weer", async ({ page, naar, antwoorden }) => {
  await naar("/dashboard");
  antwoorden.aanpassing = (p) => (p === "/api/insights" ? { status: 503, inhoud: {} } : undefined);
  await page.getByRole("navigation", { name: "Hoofdnavigatie" }).getByRole("link", { name: "Inzichten" }).click();
  await expect(page.locator("main").getByRole("alert").first()).toContainText("De resultaten konden niet worden geladen.");
  antwoorden.aanpassing = undefined;
  await page.locator("main").getByRole("button", { name: "Opnieuw proberen" }).first().click();
  await expect(page.locator("main").getByRole("alert")).toHaveCount(0);
});

test("bestand van een oude versie weg: Mafix herlaadt één keer zelf", async ({ page, naar }) => {
  await naar("/dashboard");
  await page.evaluate(() => { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "/_next/static/css/bestaat-niet.css"; document.head.append(l); });
  await expect(page).toHaveURL(/dashboard\?v=/);
  await expect(page.locator("main")).toBeVisible();
});
