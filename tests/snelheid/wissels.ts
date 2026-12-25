// Meet elke paginawissel met de echte server, een nagebootste database met
// vaste wachttijden (achterkant.mjs) en een vast netwerk. Eén rondje opent
// alle onderdelen voor het eerst en daarna nog een keer (terugkeer).
//
//   BASE=http://localhost:3131 SOORT=pc|telefoon RONDES=10 UIT=uitkomst.json \
//   node --experimental-strip-types tests/snelheid/wissels.ts
import { writeFileSync } from "node:fs";
import { chromium, type Page } from "@playwright/test";
import { inloggen } from "./inloggen.ts";

const BASE = process.env.BASE || "http://localhost:3131";
const SOORT = process.env.SOORT === "telefoon" ? "telefoon" : "pc";
const RONDES = Number(process.env.RONDES || 10), WERKERS = Number(process.env.WERKERS || 2);
// Pc: vaste verbinding thuis plus de weg via het CDN naar de server (60 ms). Telefoon: gewone 4G (9 Mbit/s, 170 ms) en een vier keer tragere processor.
export const NET = { pc: { latency: 60, down: 40e6 / 8, up: 10e6 / 8, cpu: 1 }, telefoon: { latency: 170, down: 9e6 / 8, up: 4e6 / 8, cpu: 4 } };
export const ROUTES = ["/dashboard", "/inbox", "/contacten", "/studio", "/social", "/email", "/calendar", "/reviews", "/ads", "/seo", "/inzichten", "/brand-hub", "/library", "/account/integraties", "/account", "/agent", "/beheer"];
const DAGELIJKS = ["/dashboard", "/inbox", "/studio", "/reviews"];

export type Wissel = { route: string; soort: "eerste" | "terug"; reactie: number; klaar: number; inhoud: number; verzoeken: string[]; kb: number; js: number; blok: number; cls: number; inp: number };

/** Draait in de pagina: kijkt elk beeldje wat er te zien is. */
function kijker() {
  const w = window as unknown as { __m: { klik: number; doel: string; reactie: number; punten: [number, boolean, boolean][]; blok: number; cls: number; inp: number; aan: boolean } };
  const nieuw = () => ({ klik: 0, doel: "", reactie: 0, punten: [] as [number, boolean, boolean][], blok: 0, cls: 0, inp: 0, aan: false });
  w.__m = nieuw();
  const LADEN = '[aria-busy="true"],[class*="skelet"],[class*="-skel"],[class*="spin"],[class*="pw-loading"],.ws-boot,.is-loading';
  const zichtbaar = (e: Element) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden"; };
  const bezig = (main: Element) => {
    for (const e of main.querySelectorAll(LADEN)) if (zichtbaar(e)) return true;
    for (const e of main.querySelectorAll("p,div,span,li")) if (e.childElementCount < 2 && /(laden|geladen|ophalen|opgehaald)…\s*$/.test(e.textContent || "") && (e.textContent || "").length < 90 && zichtbaar(e)) return true;
    return false;
  };
  document.addEventListener("click", (e) => {
    const a = (e.target as Element).closest?.("a[href]") as HTMLAnchorElement | null;
    if (!w.__m.aan || !a || w.__m.klik) return;
    w.__m.klik = e.timeStamp;
    w.__m.doel = new URL(a.href).pathname;
    const zien = new MutationObserver((ms) => {
      if (w.__m.reactie || !ms.some((m) => (m.type === "attributes" ? (m.target as Element).getAttribute(m.attributeName!) !== m.oldValue : !!(m.target as Element).closest?.("main")))) return;
      w.__m.reactie = -1;
      requestAnimationFrame(() => setTimeout(() => (w.__m.reactie = performance.now()), 0));
      zien.disconnect();
    });
    for (const el of document.querySelectorAll("main,.side-nav,.side-nav-system,.mb-bar,.agent-side,#main-sidebar")) zien.observe(el, { subtree: true, childList: el.matches("main"), attributes: true, attributeOldValue: true, attributeFilter: ["aria-current", "data-bezig"] });
  }, true);
  const stap = () => {
    const m = w.__m;
    if (m.klik) {
      const main = document.querySelector("main") || document.body;
      const daar = location.pathname === m.doel;
      const kop = !!main.querySelector("h1,h2,h3,textarea");
      const b = !daar || !kop || bezig(main);
      // De pagina zelf staat er (kop en bediening), ook als een onderdeel nog laadt.
      const staat = daar && kop && !main.querySelector("[data-laadscherm]") && !document.querySelector(".ws-boot");
      const l = m.punten.at(-1);
      if (!l || l[1] !== !b || l[2] !== staat) m.punten.push([performance.now(), !b, staat]);
    }
    requestAnimationFrame(stap);
  };
  requestAnimationFrame(stap);
  new PerformanceObserver((l) => l.getEntries().forEach((e) => (w.__m.blok += Math.max(0, e.duration - 50)))).observe({ type: "longtask" });
  new PerformanceObserver((l) => (l.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]).forEach((e) => !e.hadRecentInput && (w.__m.cls += e.value))).observe({ type: "layout-shift" });
  new PerformanceObserver((l) => (l.getEntries() as unknown as { duration: number; interactionId: number }[]).forEach((e) => e.interactionId && (w.__m.inp = Math.max(w.__m.inp, e.duration)))).observe({ type: "event", durationThreshold: 16 } as PerformanceObserverInit);
  (window as unknown as { __opnieuw: () => void }).__opnieuw = () => { w.__m = { ...nieuw(), aan: true }; };
}

export async function klik(page: Page, route: string, soort: keyof typeof NET = SOORT) {
  if (soort === "pc") {
    const l = page.locator(`#main-sidebar a[href="${route}"]`).last();
    await l.scrollIntoViewIfNeeded();
    await l.hover();
    await page.waitForTimeout(80);
    return l.click({ noWaitAfter: true });
  }
  if (route === "/agent") return page.locator(".mb-top-agent").tap({ noWaitAfter: true });
  if (DAGELIJKS.includes(route)) return page.locator(`.mb-bar a[href="${route}"]`).tap({ noWaitAfter: true });
  await page.locator(".mb-bar button").tap();
  const l = page.locator(`.mb-more a[href="${route}"]`).first();
  await l.scrollIntoViewIfNeeded();
  await page.waitForTimeout(250);
  return l.tap({ noWaitAfter: true });
}

export async function openen(browser: Awaited<ReturnType<typeof chromium.launch>>, soort: keyof typeof NET = SOORT, wie = "een") {
  const n = NET[soort];
  const context = await browser.newContext({ baseURL: BASE, locale: "nl-NL", timezoneId: "Europe/Amsterdam", ...(soort === "telefoon" ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 } : { viewport: { width: 1440, height: 900 } }) });
  await inloggen(context, BASE, wie);
  await context.addInitScript(kijker);
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: n.latency, downloadThroughput: n.down, uploadThroughput: n.up });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: n.cpu });
  return { context, page, cdp };
}

export async function ronde(browser: Awaited<ReturnType<typeof chromium.launch>>, nr: number, apparaat: keyof typeof NET = SOORT) {
  const { context, page, cdp } = await openen(browser, apparaat);
  const uit: Wissel[] = [];
  let net: { url: string; type: string; bytes: number }[] = [];
  const open = new Map<string, { url: string; type: string; bytes: number }>();
  cdp.on("Network.requestWillBeSent", (e) => { if (!e.request.url.startsWith("http")) return; const r = { url: e.request.url, type: e.type || "", bytes: 0 }; open.set(e.requestId, r); net.push(r); });
  cdp.on("Network.loadingFinished", (e) => { const r = open.get(e.requestId); if (r) r.bytes = e.encodedDataLength; });
  // Opstarten: het rondje begint op het dashboard.
  const t = Date.now();
  await page.goto("/dashboard", { waitUntil: "commit" });
  await page.waitForFunction(() => !!document.querySelector("main h1, main h2") && !document.querySelector(".ws-boot"), undefined, { timeout: 60_000 });
  const start = { werkruimte: Date.now() - t };
  await page.waitForTimeout(3500);
  const beheer = await page.locator('a[href="/beheer"]').count();
  // Andere volgorde per ronde, zodat geen route altijd vooraan staat.
  const rest = ROUTES.filter((r) => r !== "/dashboard" && (r !== "/beheer" || beheer || apparaat === "telefoon"));
  const volgorde = rest.map((_, i) => rest[(i * 5 + nr * 3) % rest.length]);
  for (const [soort, lijst] of [["eerste", volgorde], ["terug", [...volgorde, "/dashboard"]]] as const)
    for (const route of lijst) {
      // Vraag Mafix heeft op een telefoon geen onderbalk: eerst sluiten, dat telt niet mee.
      if (apparaat === "telefoon" && page.url().endsWith("/agent")) {
        await page.getByRole("button", { name: "Vraag Mafix sluiten" }).tap();
        await page.waitForURL((u) => u.pathname !== "/agent");
        await page.waitForTimeout(1500);
      }
      await page.evaluate(() => (window as unknown as { __opnieuw: () => void }).__opnieuw());
      net = [];
      await klik(page, route, apparaat);
      // Klaar als er 1,2 seconde niets meer laadt.
      await page.waitForFunction(() => { const m = (window as unknown as { __m: { klik: number; punten: [number, boolean, boolean][] } }).__m; const l = m.punten.at(-1); return m.klik && l && l[1] && performance.now() - l[0] > 1200; }, undefined, { timeout: 20_000, polling: 100 }).catch(() => console.log("nooit klaar", route, soort));
      const m = await page.evaluate(() => (window as unknown as { __m: { klik: number; reactie: number; punten: [number, boolean, boolean][]; blok: number; cls: number; inp: number } }).__m);
      const eerste = m.punten.find((p) => p[2]);
      const mijn = net.filter((r) => !/_rsc=/.test(r.url) || new URL(r.url).pathname === route);
      uit.push({
        route, soort, reactie: Math.round(m.reactie - m.klik), klaar: Math.round((m.punten.at(-1)?.[0] ?? NaN) - m.klik), inhoud: Math.round((eerste?.[0] ?? NaN) - m.klik),
        verzoeken: mijn.map((r) => new URL(r.url).pathname + (/_rsc=/.test(r.url) ? " (pagina)" : "")).filter((u) => !u.startsWith("/_next/static")),
        kb: Math.round(net.reduce((n, r) => n + r.bytes, 0) / 1024), js: Math.round(net.filter((r) => /\.js(\?|$)/.test(r.url)).reduce((n, r) => n + r.bytes, 0) / 1024), blok: Math.round(m.blok), cls: +m.cls.toFixed(3), inp: Math.round(m.inp),
      });
    }
  await context.close();
  return { start, uit };
}

export const kwart = (a: number[], q: number) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.ceil(s.length * q) - 1)]; };
if (process.argv[1]?.endsWith("wissels.ts")) {
  const browser = await chromium.launch();
  const nrs = Array.from({ length: RONDES }, (_, i) => i), alles: Wissel[] = [], starts: number[] = [];
  await Promise.all(Array.from({ length: WERKERS }, async () => { for (let nr = nrs.shift(); nr !== undefined; nr = nrs.shift()) { const r = await ronde(browser, nr).catch((e) => (console.log("ronde mislukt", nr, String(e).slice(0, 300)), null)); if (r) { alles.push(...r.uit); starts.push(r.start.werkruimte); } } }));
  await browser.close();
  if (process.env.UIT) writeFileSync(process.env.UIT, JSON.stringify({ soort: SOORT, starts, alles }));
  console.log(`${SOORT}: opstarten mediaan ${kwart(starts, 0.5)} p75 ${kwart(starts, 0.75)} ms`);
  console.log("route | soort | n | reactie p50/p75 | inhoud p50/p75 | klaar p50/p75 | verzoeken | kB (js) | blok p75 | cls max | inp p75");
  for (const soort of ["eerste", "terug"] as const) {
    for (const route of [...ROUTES, "alles"]) {
      const r = alles.filter((x) => x.soort === soort && (route === "alles" || x.route === route));
      if (!r.length) continue;
      const k = (f: (x: Wissel) => number) => `${kwart(r.map(f), 0.5)}/${kwart(r.map(f), 0.75)}`;
      console.log([route, soort, r.length, k((x) => x.reactie), k((x) => x.inhoud), k((x) => x.klaar), kwart(r.map((x) => x.verzoeken.length), 0.5), `${kwart(r.map((x) => x.kb), 0.5)} (${kwart(r.map((x) => x.js), 0.5)})`, kwart(r.map((x) => x.blok), 0.75), Math.max(...r.map((x) => x.cls)), kwart(r.map((x) => x.inp), 0.75)].join(" | "));
    }
  }
}
