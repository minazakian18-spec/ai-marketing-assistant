import type { Page } from "@playwright/test";
import { expect, test } from "../mobiel/basis.ts";

// Dashboard aanpassen en de periode kiezen, met muis en toetsenbord.
const blokken = (page: Page, sectie: string) => page.locator(`[data-section="${sectie}"] [data-widget]`).evaluateAll((l) => l.map((e) => (e as HTMLElement).dataset.widget));
const bewaard = (v: { methode: string; pad: string; inhoud: string }[]) => v.filter((x) => x.pad === "/api/dashboard/preferences" && x.methode === "PUT");

test("annuleren zet alles terug, opslaan bewaart het pas", async ({ page, naar, verzonden }) => {
  await naar("/dashboard");
  const resultaten = await blokken(page, "results");
  await page.getByRole("button", { name: "Aanpassen" }).click();
  await page.getByRole("button", { name: "Google-reviews verbergen" }).click();
  await page.getByRole("button", { name: "Google-score verbergen" }).click();
  await page.getByRole("button", { name: "Sectie Resultaten omhoog" }).click();
  await page.getByRole("button", { name: "Annuleren" }).click();
  expect(await blokken(page, "results")).toEqual(resultaten);
  await expect(page.locator('[data-kpi="rating"]')).toBeVisible();
  await expect(page.locator(".dash-tool")).toHaveCount(0);
  expect(bewaard(verzonden)).toEqual([]);

  await page.getByRole("button", { name: "Aanpassen" }).click();
  await page.getByRole("button", { name: "Google-reviews verbergen" }).click();
  await page.getByRole("button", { name: "Vraag Mafix toevoegen" }).click();
  expect(bewaard(verzonden)).toEqual([]);
  await page.getByRole("button", { name: "Opslaan" }).click();
  await expect(page.locator(".dash-tool")).toHaveCount(0);
  expect(bewaard(verzonden)).toHaveLength(1);
  const { layout } = JSON.parse(bewaard(verzonden)[0].inhoud);
  expect(layout.hidden).toEqual(["reviews"]);
  expect(await blokken(page, "results")).toEqual(resultaten.filter((x) => x !== "reviews"));
});

test("lukt opslaan niet, dan blijven de wijzigingen staan", async ({ page, naar, antwoorden }) => {
  await naar("/dashboard");
  antwoorden.aanpassing = (p, m) => (p === "/api/dashboard/preferences" && m === "PUT" ? { status: 503, inhoud: {} } : undefined);
  await page.getByRole("button", { name: "Aanpassen" }).click();
  await page.getByRole("button", { name: "Inbox verbergen" }).click();
  await page.getByRole("button", { name: "Opslaan" }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("Opslaan is niet gelukt");
  expect(await blokken(page, "today")).toEqual(["todos", "planning"]);
  await expect(page.getByRole("button", { name: "Opslaan" })).toBeEnabled();
});

test("blokken verplaatsen met het toetsenbord en met de muis", async ({ page, naar }) => {
  await naar("/dashboard");
  await page.getByRole("button", { name: "Aanpassen" }).click();
  await page.locator('[data-grip="inbox"]').focus();
  await page.keyboard.press("ArrowLeft");
  expect(await blokken(page, "today")).toEqual(["todos", "inbox", "planning"]);
  await expect(page.locator('[data-grip="inbox"]')).toBeFocused();
  await page.locator('[data-widget="contacts"] .dash-grip').dragTo(page.locator('[data-widget="content"]'));
  expect(await blokken(page, "mafix")).toEqual(["contacts", "content"]);
  await page.getByRole("button", { name: "Standaardindeling" }).click();
  expect(await blokken(page, "mafix")).toEqual(["content", "contacts"]);
});

test("eigen periode: typen, een fout zien en na herladen onthouden", async ({ page, naar }) => {
  await naar("/dashboard");
  await page.getByRole("button", { name: /^Periode/ }).click();
  const van = page.getByRole("textbox", { name: "Van" }), tot = page.getByRole("textbox", { name: "Tot en met" });
  await van.fill("10-12-2026");
  await tot.fill("3-12-2026");
  await page.getByRole("button", { name: "Toepassen" }).click();
  await expect(page.locator(".pp-problem")).toContainText("vóór");
  await van.fill("3-12-2026");
  await tot.fill("10 dec 2026");
  const vraag = page.waitForRequest((r) => r.url().includes("/api/dashboard?from=2026-12-03&to=2026-12-10"));
  await page.keyboard.press("Enter");
  await vraag;
  await expect(page.getByRole("button", { name: /^Periode/ })).toHaveText("3 – 10 dec 2026");
  await page.reload();
  await expect(page.getByRole("button", { name: /^Periode/ })).toHaveText("3 – 10 dec 2026");
  // Met de pijltjes door de kalender, Escape sluit en geeft de knop de focus terug.
  await page.getByRole("button", { name: /^Periode/ }).click();
  await page.getByRole("button", { name: "donderdag 10 december 2026" }).focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("button", { name: "woensdag 9 december 2026" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Periode kiezen" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Periode/ })).toBeFocused();
});
