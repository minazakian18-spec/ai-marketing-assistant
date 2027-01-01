import type { Page } from "@playwright/test";
import { expect, test } from "../mobiel/basis.ts";

// De inbox met drie kolommen: kiezen, afhandelen, notities en klantgegevens.
type Verzoek = { methode: string; pad: string; inhoud: string };
const naarKlant = (v: Verzoek[]) => v.filter((x) => x.methode === "POST" && /\/messages$/.test(x.pad));
const eerste = async (page: Page) => {
  await page.locator(".ib-item").first().click();
  await expect(page.locator(".ib-compose-box")).toBeVisible();
};

test("kanaal kiezen in het filtermenu en alles weer wissen", async ({ page, naar }) => {
  await naar("/inbox");
  await expect(page.locator(".ib-item").first()).toBeVisible();
  const alles = await page.locator(".ib-item").count();
  await page.getByRole("button", { name: /^Filter en sortering/ }).click();
  await page.getByRole("menuitemradio", { name: /Facebook/ }).click();
  await expect(page.locator(".ib-filtered")).toContainText("Facebook");
  await expect.poll(() => page.locator(".ib-item").count()).toBeLessThan(alles);
  // Het tabblad houdt het gekozen kanaal vast.
  const vraag = page.waitForRequest((r) => /\/api\/inbox\?/.test(r.url()) && r.url().includes("filter=reply"));
  await page.getByRole("button", { name: /^Te beantwoorden/ }).click();
  expect((await vraag).url()).toContain("channel=messenger");
  await page.getByRole("button", { name: "Wissen" }).click();
  await expect(page.locator(".ib-filtered")).toHaveCount(0);
  await page.getByRole("button", { name: /^Alle/ }).click();
  await expect(page.locator(".ib-item")).toHaveCount(alles);
});

test("afhandelen kun je ongedaan maken, en terugvinden", async ({ page, naar, verzonden }) => {
  await naar("/inbox");
  await eerste(page);
  const naam = await page.locator(".ib-thread-title h2").innerText();
  await page.getByRole("button", { name: "Afhandelen", exact: true }).click();
  await expect(page.locator(".mafix-toast")).toContainText(naam);
  await page.getByRole("button", { name: "Ongedaan maken" }).click();
  await expect(page.locator(".ib-thread-title h2")).toHaveText(naam);
  const status = verzonden.filter((v) => v.methode === "PATCH").map((v) => JSON.parse(v.inhoud).status);
  expect(status).toEqual(["resolved", "open"]);
  await page.getByRole("button", { name: /^Filter en sortering/ }).click();
  const vraag = page.waitForRequest((r) => r.url().includes("filter=resolved"));
  await page.getByRole("menuitemradio", { name: "Alleen afgehandeld" }).click();
  await vraag;
});

test("een notitie komt nooit in het antwoord, en een voorstel gaat niet vanzelf weg", async ({ page, naar, verzonden }) => {
  await naar("/inbox");
  await eerste(page);
  const veld = page.locator("#ib-input");
  await page.getByRole("tab", { name: "Interne notitie" }).click();
  await expect(page.getByText("De klant ziet dit niet")).toBeVisible();
  await veld.fill("Vaste gast, geef het raamtafeltje.");
  await page.getByRole("tab", { name: "Antwoord", exact: true }).click();
  await expect(veld).toHaveValue("");
  await veld.fill("Mijn eigen tekst");
  await page.getByRole("button", { name: "Mafix AI" }).click();
  await page.getByRole("menuitem", { name: "Antwoord voorstellen" }).click();
  await expect(page.locator(".ib-ai-note")).toContainText("Concept van Mafix AI");
  await page.getByRole("button", { name: "Ongedaan maken" }).click();
  await expect(veld).toHaveValue("Mijn eigen tekst");
  await page.getByRole("tab", { name: "Interne notitie" }).click();
  await expect(veld).toHaveValue("Vaste gast, geef het raamtafeltje.");
  await page.getByRole("button", { name: "Notitie opslaan" }).click();
  await expect.poll(() => verzonden.filter((v) => /\/notes$/.test(v.pad)).length).toBe(1);
  expect(naarKlant(verzonden)).toEqual([]);
});

test("klantgegevens staan open en onthouden je keuze; het gesprek houdt 480 pixels", async ({ page, naar }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await naar("/inbox");
  await eerste(page);
  await expect(page.locator(".ib-context")).toBeVisible();
  await page.getByRole("button", { name: "Klantgegevens verbergen" }).click();
  await expect(page.locator(".ib-context")).toBeHidden();
  await naar("/inbox");
  await eerste(page);
  await expect(page.locator(".ib-context")).toBeHidden();
  await page.getByRole("button", { name: "Klantgegevens tonen" }).click();
  for (const width of [1024, 1100, 1280, 1338, 1440, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(page.locator(".ib-list")).toBeVisible();
    await expect.poll(async () => (await page.locator(".ib-thread").boundingBox())!.width, { message: String(width) }).toBeGreaterThanOrEqual(480);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  }
});

test("een gesprek dat niet laadt, zegt dat en kun je opnieuw openen", async ({ page, naar, antwoorden }) => {
  await naar("/inbox");
  antwoorden.aanpassing = (p, m) => (m === "GET" && /^\/api\/inbox\/[0-9a-f-]{36}$/.test(p) ? { status: 503, inhoud: { error: "Even niet bereikbaar." } } : undefined);
  await page.locator(".ib-item").first().click();
  await expect(page.getByText("Gesprek niet geladen")).toBeVisible();
  antwoorden.aanpassing = undefined;
  await page.getByRole("button", { name: "Opnieuw proberen" }).click();
  await expect(page.locator(".ib-compose-box")).toBeVisible();
});

test("een link naar een gesprek opent meteen het juiste gesprek", async ({ page, naar }) => {
  const lijst = page.waitForResponse((r) => /\/api\/inbox\?/.test(r.url()));
  await naar("/inbox");
  const { id, contact } = (await (await lijst).json()).conversations[1];
  await naar("/inbox?gesprek=" + id);
  await expect(page.locator(".ib-thread-title h2")).toHaveText(contact.name);
  await expect(page).toHaveURL(/\/inbox$/);
});
