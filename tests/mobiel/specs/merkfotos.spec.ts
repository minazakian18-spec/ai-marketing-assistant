import { test, expect } from "../basis.ts";
import { meten } from "../meten.ts";
import { werkruimte } from "../gegevens.ts";

// Merkfoto's naar de Bibliotheek: de knop, terugdraaien, te weinig ruimte, en
// een nieuwe foto in de Brand Hub gaat meteen naar de Bibliotheek.

const foto = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const verwijzing = "/api/library/media/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
// Posts zonder foto's: die hebben een eigen melding.
const metLogo = (logo: string) => ({ ...werkruimte, posts: werkruimte.posts.map((p) => ({ ...p, media: [] })), profile: { ...werkruimte.profile, logo } });

for (const [apparaat, viewport] of [["computer", { width: 1440, height: 900 }], ["telefoon", { width: 390, height: 844 }]] as const)
  test.describe(apparaat, () => {
    test.use({ gegevens: metLogo(foto), viewport });

    test("de knop zet merkfoto's over en kan het terugdraaien", async ({ page, naar, antwoorden, verzonden, fouten }) => {
      antwoorden.aanpassing = (pad) => {
        if (pad !== "/api/library/brand-photos") return;
        const laatste = JSON.parse(verzonden.at(-1)!.inhoud).action;
        return { inhoud: laatste === "restore" ? { restored: 1, left: 0 } : { moved: 1, skipped: 0, full: false } };
      };
      await naar("/library");
      const melding = page.locator(".lb-legacy");
      await expect(melding).toContainText("1 foto uit je Brand Hub staat nog in je werkruimte zelf");
      expect(await page.evaluate(meten, undefined)).toMatchObject({ breder: 0, buiten: [], bedekt: [] });
      await melding.getByRole("button", { name: "Naar Bibliotheek" }).click();
      await expect(melding).toContainText("Je merkfoto's staan nu in de Bibliotheek");
      await expect(page.getByText("1 merkfoto in de Bibliotheek gezet.")).toBeVisible();
      await melding.getByRole("button", { name: "Ongedaan maken" }).click();
      await expect(page.getByText("1 merkfoto teruggezet.")).toBeVisible();
      await expect(melding).toContainText("nog in je werkruimte zelf");
      expect(verzonden.filter((v) => v.pad === "/api/library/brand-photos").map((v) => JSON.parse(v.inhoud).action)).toEqual(["move", "restore"]);
      expect(fouten).toEqual([]);
    });

    test("te weinig ruimte: een duidelijke uitleg, niets veranderd", async ({ page, naar, antwoorden }) => {
      antwoorden.aanpassing = (pad) => (pad === "/api/library/brand-photos" ? { inhoud: { moved: 0, skipped: 0, full: true } } : undefined);
      await naar("/library");
      await page.getByRole("button", { name: "Naar Bibliotheek" }).click();
      await expect(page.getByText("Er is niets veranderd: je merkfoto's blijven gewoon werken.")).toBeVisible();
      await expect(page.locator(".lb-legacy")).toContainText("nog in je werkruimte zelf");
    });
  });

test.describe("al verplaatst", () => {
  test.use({ gegevens: metLogo(verwijzing) });
  test("er staat geen melding", async ({ page, naar }) => {
    await naar("/library");
    await expect(page.getByText("truffelpasta.jpg").first()).toBeVisible();
    await expect(page.locator(".lb-legacy")).toHaveCount(0);
  });
});

for (const [naam, gelukt] of [["komt in de Bibliotheek", true], ["blijft in de werkruimte als opslaan daar niet lukt", false]] as const)
  test("een nieuw logo " + naam, async ({ page, naar, antwoorden, verzonden }) => {
    antwoorden.aanpassing = (pad, methode) => (pad === "/api/library/files" && methode === "POST" ? (gelukt ? { inhoud: { ids: [verwijzing.split("/").pop()] } } : { status: 413, inhoud: { error: "Vol" } }) : undefined);
    await naar("/brand-hub");
    const keuze = page.locator(".bh-logo input[type=file]");
    if (!(await keuze.count())) await page.getByRole("button", { name: /Huisstijl|Visuele|Uitstraling|Beeld/ }).first().click();
    await keuze.setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: Buffer.from(foto.split(",")[1], "base64") });
    await expect(page.locator(".bh-logo img")).toHaveAttribute("src", gelukt ? verwijzing : /^data:image\/png;base64,/);
    expect(verzonden.filter((v) => v.pad === "/api/library/files")).toHaveLength(1);
  });
