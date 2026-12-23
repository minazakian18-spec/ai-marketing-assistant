import { expect, test } from "../basis.ts";

// Traag mobiel netwerk (1,6 Mbit/s, 150 ms) en een vier keer tragere processor.
test.use({ viewport: { width: 390, height: 844 } });
for (const pad of ["/dashboard", "/inbox", "/studio", "/calendar", "/reviews", "/agent"])
  test("snelheid " + pad, async ({ page, verzonden, fouten }) => {
    void verzonden;
    void fouten;
    test.setTimeout(60_000);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 94_000 });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await page.addInitScript(() => {
      const w = window as unknown as { __cls: number };
      w.__cls = 0;
      new PerformanceObserver((l) => {
        for (const e of l.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) w.__cls += e.value;
      }).observe({ type: "layout-shift", buffered: true });
    });
    const begin = Date.now();
    await page.goto(pad, { waitUntil: "commit" });
    await page.locator("main h1:visible, main h2:visible, main h3:visible, main textarea:visible, .ib-item:visible").first().waitFor();
    const klaar = Date.now() - begin;
    await page.waitForLoadState("load");
    await page.waitForTimeout(1500);
    const m = await page.evaluate(() => {
      const r = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
      return { kb: Math.round(r.reduce((n, e) => n + e.transferSize, 0) / 1024), cls: +(window as unknown as { __cls: number }).__cls.toFixed(3) };
    });
    console.log(`SNEL ${pad} bruikbaar na ${klaar} ms, ${m.kb} kB, verschuiving ${m.cls}`);
    expect(klaar).toBeLessThan(12_000);
    expect(m.cls).toBeLessThan(0.1);
  });
