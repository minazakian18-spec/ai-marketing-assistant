import { expect, test as basis, type Page } from "@playwright/test";
import { ACHTERKANT, inloggen, sql } from "../inloggen.ts";
import { WERKRUIMTE } from "../vulling.ts";

// Bekende gegevens blijven in het geheugen van het tabblad. Hier staat vast dat
// niemand daardoor ooit iets van een ander ziet, ook niet heel even.
const EEN = /Giovanni/, TWEE = /Roos/;
const test = basis.extend<{ zie: (page: Page) => Promise<() => Promise<string>> }>({
  // Onthoudt alles wat er ook maar één beeldje lang op het scherm stond.
  zie: async ({}, geef) => {
    await geef(async (page) => {
      await page.addInitScript(() => {
        const w = window as unknown as { __gezien: Set<string> };
        w.__gezien = new Set();
        const kijk = () => { w.__gezien.add(document.body?.innerText || ""); requestAnimationFrame(kijk); };
        kijk();
      });
      return () => page.evaluate(() => [...(window as unknown as { __gezien: Set<string> }).__gezien].join("\n"));
    });
  },
});
const menu = (page: Page, href: string) => page.locator(`#main-sidebar a[href="${href}"]`).last();
const open = async (page: Page, href: string, kop: string | RegExp) => {
  await menu(page, href).click();
  await expect(page.locator("main h1").filter({ hasText: kop }).first()).toBeVisible();
  await expect(page.locator("[data-laadscherm]")).toHaveCount(0);
};

test("uitloggen en een ander logt in op dezelfde browser: niets van de eerste", async ({ page, context, baseURL, zie }) => {
  await inloggen(context, baseURL!, "een");
  await page.goto("/dashboard");
  await expect(page.locator("#main-sidebar")).toContainText(EEN);
  await open(page, "/inbox", "Inbox");
  await expect(page.locator(".ib-item").first()).toBeVisible();
  // Uitloggen via de app zelf.
  await page.getByRole("button", { name: /account/i }).first().click();
  await page.getByRole("menuitem", { name: /Uitloggen/ }).or(page.getByRole("button", { name: /Uitloggen/ })).first().click();
  await page.waitForURL(/login/);
  await context.clearCookies();
  await inloggen(context, baseURL!, "twee");
  const gezien = await zie(page);
  await page.goto("/dashboard");
  await expect(page.locator("#main-sidebar")).toContainText(TWEE);
  await open(page, "/inbox", "Inbox");
  await page.goBack();
  await expect(page.locator("main h1").first()).toBeVisible();
  expect(await gezien()).not.toMatch(/Giovanni|Sanne de Vries|Oosterkamp/);
  // Terug naar vóór het inloggen van de ander: nog steeds niets.
  await page.goBack().catch(() => {});
  await page.goBack().catch(() => {});
  await page.waitForTimeout(1500);
  expect(await page.locator("body").innerText()).not.toMatch(/Giovanni|Sanne de Vries/);
});

test("twee tabbladen: logt een ander in, dan toont het oude tabblad niets meer van de eerste", async ({ page, context, baseURL }) => {
  await inloggen(context, baseURL!, "een");
  await page.goto("/dashboard");
  await open(page, "/inbox", "Inbox");
  await expect(page.locator(".ib-item").first()).toBeVisible();
  await context.clearCookies();
  await inloggen(context, baseURL!, "twee");
  const ander = await context.newPage();
  await ander.goto("/dashboard");
  await expect(ander.locator("#main-sidebar")).toContainText(TWEE);
  // Het eerste tabblad merkt het zelf en begint opnieuw, nu als de ander.
  await expect(page.locator("#main-sidebar")).toContainText(TWEE);
  await expect(page.locator("body")).not.toContainText(EEN);
  await open(page, "/inbox", "Inbox");
  await expect(page.locator("body")).not.toContainText("Sanne de Vries");
});

test("antwoordt de server ineens voor een ander (koekje gewisseld), dan verschijnt dat nooit tussen de oude gegevens", async ({ page, context, baseURL }) => {
  await inloggen(context, baseURL!, "twee");
  await page.goto("/account/meldingen");
  await expect(page.locator("main")).toContainText("GEHEIM VAN ROOS");
  await context.clearCookies();
  await inloggen(context, baseURL!, "een");
  await menu(page, "/inbox").click();
  await expect(page.locator("#main-sidebar")).toContainText(EEN);
  await expect(page.locator("body")).not.toContainText(TWEE);
  await page.goto("/account/meldingen");
  await expect(page.locator("main")).toContainText("Nieuwe review");
  await expect(page.locator("body")).not.toContainText("GEHEIM");
});

test("wisselen van werkruimte: alleen gegevens van de nieuwe", async ({ page, context, baseURL, zie }) => {
  await inloggen(context, baseURL!, "een");
  await page.goto("/dashboard");
  await open(page, "/inbox", "Inbox");
  await expect(page.locator(".ib-item").first()).toBeVisible();
  await page.goto("/account/team");
  const gezien = await zie(page);
  await page.locator(".st-channel", { hasText: "Tweede Vestiging" }).getByRole("button", { name: "Openen" }).click();
  await page.waitForURL(/dashboard/);
  await expect(page.locator("#main-sidebar")).toContainText("Pizzeria");
  await open(page, "/inbox", "Inbox");
  await open(page, "/library", "Bibliotheek");
  expect(await gezien()).not.toMatch(/Ristorante|Sanne de Vries|Foto van de grote tafel/);
});

test("toegang ingetrokken tijdens het werk: bij de volgende stap is alles weg", async ({ page, context, baseURL }) => {
  await inloggen(context, baseURL!, "twee");
  await page.goto("/dashboard");
  await expect(page.locator("#main-sidebar")).toContainText(TWEE);
  await sql(`update public.workspaces set access_status='suspended' where id='${WERKRUIMTE.ander}'`);
  try {
    // Al bij het aanwijzen van het menu merkt de app het: dan is het menu er niet meer.
    await menu(page, "/inbox").click({ timeout: 3000 }).catch(() => {});
    await expect(page.locator(".ws-access")).toBeVisible();
    await expect(page.locator("#main-sidebar")).toHaveCount(0);
    await expect(page.locator("body")).not.toContainText(TWEE);
  } finally {
    await sql(`update public.workspaces set access_status='approved' where id='${WERKRUIMTE.ander}'`);
  }
});

test("sessie elders beëindigd: melding met inloggen, geen oude gegevens op een andere pagina, getypte tekst blijft staan", async ({ page, context, baseURL }) => {
  const s = await inloggen(context, baseURL!, "een");
  await page.goto("/inbox");
  await page.locator(".ib-item").first().click();
  const veld = page.locator("main textarea").first();
  await veld.fill("Dit antwoord mag niet verdwijnen");
  const id = JSON.parse(Buffer.from(s.access_token.split(".")[1], "base64url").toString()).session_id;
  await fetch(`${ACHTERKANT}/test/intrekken?sessie=${id}`);
  // De Inbox kijkt vanzelf of er iets nieuws is en merkt het dan.
  await page.evaluate(() => void document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByRole("alert").filter({ hasText: "Je bent uitgelogd" })).toBeVisible();
  // De tekst staat er nog, zodat iemand hem kan bewaren voor het inloggen.
  await page.waitForTimeout(1000);
  await expect(veld).toHaveValue("Dit antwoord mag niet verdwijnen");
  await menu(page, "/library").click();
  await page.waitForTimeout(1500);
  await expect(page.locator("body")).not.toContainText("Foto van de grote tafel");
  await page.getByRole("link", { name: "Inloggen" }).click();
  await expect(page).toHaveURL(/login/);
});

test("verlopen toegangsbewijs wordt stil vernieuwd", async ({ page, context, baseURL }) => {
  await inloggen(context, baseURL!, "een", 1);
  await page.waitForTimeout(1500);
  await page.goto("/dashboard");
  await expect(page.locator("#main-sidebar")).toContainText(EEN);
  await open(page, "/inbox", "Inbox");
  await expect(page.locator(".ib-item").first()).toBeVisible();
});

test("niets met klantgegevens mag ergens bewaard worden, en een verzonnen koekje opent niets", async ({ page, context, baseURL }) => {
  await inloggen(context, baseURL!, "een");
  for (const pad of ["/api/workspace?deel=tekst", "/api/workspace?deel=beelden", "/api/inbox", "/api/library", "/dashboard"]) {
    const r = await context.request.get(baseURL + pad);
    expect(r.status(), pad).toBe(200);
    expect(r.headers()["cache-control"], pad).toMatch(/no-store/);
  }
  // De pagina zelf bevat geen klantgegevens; die komen uit de API's.
  expect(await (await context.request.get(baseURL + "/dashboard")).text()).not.toMatch(/Giovanni|Ristorante/);
  const s = await inloggen(context, baseURL!, "een");
  const [kop, , handtekening] = s.access_token.split(".");
  const vals = [kop, Buffer.from(JSON.stringify({ sub: "00000000-0000-4000-8000-0000000000b2", exp: 9999999999, role: "authenticated", aud: "authenticated" })).toString("base64url"), handtekening].join(".");
  await context.clearCookies();
  const { koekjes } = await import("../inloggen.ts");
  await context.addCookies(koekjes({ ...s, access_token: vals, refresh_token: "bestaat-niet" }, baseURL!));
  expect((await context.request.get(baseURL + "/api/workspace")).status()).toBe(401);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/login/);
});

test("zijn de sleutels even niet te controleren, dan beslist de inlogdienst en springt niemand heen en weer", async ({ page, context, baseURL }) => {
  // Een sleutel die de app niet kent: de controle ter plekke lukt niet.
  const s = await inloggen(context, baseURL!, "een");
  const onbekend = await (await fetch(`${ACHTERKANT}/test/sessie?wie=een&sleutel=onbekend`)).json();
  const { koekjes } = await import("../inloggen.ts");
  void s;
  await context.clearCookies();
  await context.addCookies(koekjes(onbekend, baseURL!));
  await page.goto("/contacten");
  await expect(page).toHaveURL(/\/contacten$/);
  await expect(page.locator("#main-sidebar")).toContainText(EEN);
});
