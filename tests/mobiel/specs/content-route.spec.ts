import { test, expect } from "../basis.ts";
import { meten } from "../meten.ts";
import type { Page } from "@playwright/test";
import type { Verzoek } from "../nabootsing.ts";

// Content Studio > Maken: de hele route als klant, op telefoon en computer.
// Er gaat niets echt weg; de test leest mee wat de app zou versturen.

const plaatje = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const verder = (page: Page) => page.locator(".mr-nav .pw-next");
const geplaatst = (v: Verzoek[]) => v.filter((x) => x.pad === "/api/social/publish").map((x) => JSON.parse(x.inhoud));
const past = async (page: Page) => expect(await page.evaluate(meten, undefined)).toMatchObject({ breder: 0, buiten: [] });

async function totBekijken(page: Page) {
  await page.getByRole("button", { name: "Alles in één keer" }).click();
  await past(page);
  await verder(page).click();
  await expect(page.getByRole("heading", { name: "Welke stijl past bij je?" })).toBeFocused();
  await past(page);
  await page.getByRole("radio", { name: /Persoonlijk/ }).click();
  await expect(page.getByRole("heading", { name: "Foto en onderwerp" })).toBeVisible();
  await page.locator(".mr-drop input").setInputFiles({ name: "pizza.png", mimeType: "image/png", buffer: plaatje });
  await expect(page.locator(".mr-drop.has-photo")).toBeVisible();
  await page.locator(".mr-fields textarea").first().fill("Truffelweken in december");
  await past(page);
  await verder(page).click();
  await expect(page.getByRole("heading", { name: "Zo komt het eruit te zien" })).toBeVisible();
  await expect(page.locator(".mr-writing")).toHaveCount(0);
}

for (const [apparaat, viewport] of [["computer", { width: 1440, height: 900 }], ["telefoon", { width: 390, height: 844 }], ["kleine telefoon", { width: 320, height: 640 }]] as const)
  test.describe(apparaat, () => {
    test.use({ viewport });

    test("van niets naar geplaatst: pas na bevestigen, en één AI-vraag voor alles", async ({ page, naar, verzonden, fouten }) => {
      await naar("/studio");
      await totBekijken(page);
      const vragen = verzonden.filter((v) => v.pad.startsWith("/api/generate/"));
      expect(vragen.map((v) => v.pad)).toEqual(["/api/generate/campaign"]);
      expect(JSON.parse(vragen[0].inhoud)).toMatchObject({ style: "persoonlijk", channels: expect.arrayContaining(["instagram", "facebook", "story", "email"]) });
      await expect(page.locator(".mr-card")).toHaveCount(5);
      await past(page);

      const kaart = page.locator(".mr-card.is-shown");
      await kaart.getByRole("button", { name: "Aanpassen" }).click();
      await kaart.locator("textarea").first().fill("Mijn eigen tekst");
      await past(page);
      await verder(page).click();
      await expect(page.getByRole("heading", { name: "Wat wil je ermee doen?" })).toBeVisible();
      await past(page);
      await page.getByRole("radio", { name: /Nu plaatsen/ }).click();
      await verder(page).click();
      const vraag = page.getByRole("dialog", { name: "Nu plaatsen?" });
      await expect(vraag).toBeVisible();
      expect(geplaatst(verzonden)).toEqual([]);
      await vraag.getByRole("button", { name: "Plaatsen" }).click();
      await expect(page.getByRole("heading", { name: "Het staat online" })).toBeVisible();
      await past(page);

      const weg = geplaatst(verzonden);
      expect(weg.map((w) => w.platforms)).toEqual([["instagram"], ["instagram"], ["facebook"], ["facebook"]]);
      expect(weg.every((w) => w.confirm === true)).toBe(true);
      // De e-mail gaat niet vanzelf weg: eerst kiezen wie hem krijgt.
      expect(verzonden.some((v) => v.pad === "/api/email/send")).toBe(false);
      const bewaard = JSON.parse(await page.evaluate(() => localStorage.getItem("marketing-ai.workspace.v1") || "{}"));
      const post = bewaard.posts.find((p: { id: string }) => p.id === weg[0].postId);
      expect(post).toMatchObject({ caption: "Mijn eigen tekst", status: "approved" });
      expect(bewaard.email.campaigns.find((c: { campaignId?: string }) => c.campaignId === post.campaignId).status).toBe("draft");
      expect(fouten).toEqual([]);
    });
  });

test.describe("telefoon", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("alles is bewaard en terug gaat een stap terug", async ({ page, naar }) => {
    await naar("/studio");
    await totBekijken(page);
    await expect(page.locator(".mr-saved")).toHaveText("Bewaard");
    await page.goBack();
    await expect(page.getByRole("heading", { name: "Foto en onderwerp" })).toBeVisible();
    await expect(page.locator(".mr-fields textarea").first()).toHaveValue("Truffelweken in december");
    await expect(page).toHaveURL(/studio\?maak=/);
  });

});

test.describe("computer", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("mislukt plaatsen: eerlijk per onderdeel, de rest blijft staan", async ({ page, naar, antwoorden }) => {
    let n = 0;
    antwoorden.aanpassing = (pad, methode) => (pad === "/api/social/publish" && methode === "POST" && ++n === 2 ? { status: 502, inhoud: { error: "Instagram gaf geen antwoord." } } : undefined);
    await naar("/studio");
    await totBekijken(page);
    await verder(page).click();
    await page.getByRole("radio", { name: /Nu plaatsen/ }).click();
    await verder(page).click();
    await page.getByRole("dialog").getByRole("button", { name: "Plaatsen" }).click();
    await expect(page.getByRole("heading", { name: "Niet alles is geplaatst" })).toBeVisible();
    await expect(page.locator(".mr-row").nth(1)).toContainText("Instagram gaf geen antwoord.");
    await expect(page.locator(".mr-row").nth(0)).toContainText("Geplaatst");
  });

  test("AI doet het niet: je houdt je tekst en kunt zelf schrijven", async ({ page, naar, antwoorden }) => {
    antwoorden.aanpassing = (pad) => (pad === "/api/generate/campaign" ? { status: 503, inhoud: { error: "AI is nu niet bereikbaar." } } : undefined);
    await naar("/studio?kanaal=facebook&brief=Truffelweken");
    await verder(page).click();
    await page.getByRole("radio", { name: /Sfeer/ }).click();
    await expect(page.locator(".mr-fields textarea").first()).toHaveValue("Truffelweken");
    await verder(page).click();
    await expect(page.getByText("AI is nu niet bereikbaar.").first()).toBeVisible();
  });
});

test("zes stijlen: elk voorbeeld past op het scherm en elke story ziet er anders uit", async ({ page, naar, verzonden }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await naar("/studio?kanaal=story&brief=Truffelweken");
  await verder(page).click();
  const stijlen = page.locator(".mr-style");
  await expect(stijlen).toHaveCount(6);
  await past(page);
  await page.getByRole("radio", { name: /Strak/ }).click();
  await expect(page.getByRole("heading", { name: "Foto en onderwerp" })).toBeVisible();
  await verder(page).click();
  await expect(page.locator(".mr-writing")).toHaveCount(0);
  await page.getByRole("button", { name: "Aanpassen" }).click();
  const beelden = new Set<string>();
  const beeld = page.locator(".mr-card .pv-story img").first();
  for (const naam of ["Strak", "Feestelijk", "Tip", "Sfeer", "Aanbieding", "Persoonlijk"]) {
    const knop = page.getByRole("button", { name: naam, exact: true });
    if ((await knop.getAttribute("aria-pressed")) !== "true") await knop.click();
    await expect(knop).toHaveAttribute("aria-pressed", "true");
    await expect.poll(async () => { const s = (await beeld.getAttribute("src")) || ""; return s.startsWith("data:") && !beelden.has(s); }).toBe(true);
    beelden.add((await beeld.getAttribute("src"))!);
  }
  expect(beelden.size).toBe(6);
  expect(verzonden.filter((v) => v.pad === "/api/generate/campaign").map((v) => JSON.parse(v.inhoud).style)).toEqual(["strak", "feestelijk", "tip", "sfeer", "aanbieding", "persoonlijk"]);
});

test.describe("testmodus", () => {
  test.use({ viewport: { width: 1440, height: 900 }, soort: "los" });

  test("een begonnen route staat bij Verder waar je was en opent op dezelfde stap", async ({ page, context, baseURL, naar }) => {
    await context.addCookies([{ name: "mafix-local-demo", value: "1", url: baseURL! }]);
    await naar("/studio?kanaal=email");
    await verder(page).click();
    await page.getByRole("radio", { name: /Sfeer/ }).click();
    await page.locator(".mr-fields textarea").first().fill("Wijn van de maand");
    await expect(page.locator(".mr-saved")).toHaveText("Bewaard");
    await page.waitForFunction(() => (localStorage.getItem("marketing-ai.workspace.v1") || "").includes("Wijn van de maand"));
    await naar("/studio");
    await page.locator(".mr-open-item", { hasText: "Wijn van de maand" }).click();
    await expect(page.getByRole("heading", { name: "Foto en onderwerp" })).toBeVisible();
    await expect(page.locator(".mr-fields textarea").first()).toHaveValue("Wijn van de maand");
    await page.reload();
    await expect(page.locator(".mr-fields textarea").first()).toHaveValue("Wijn van de maand");
  });
});
