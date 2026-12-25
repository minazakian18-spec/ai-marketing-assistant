// Waar gaat de tijd van een wissel heen? BASE=… SOORT=telefoon node --experimental-strip-types tests/snelheid/profiel.ts /calendar
import { chromium } from "@playwright/test";
import { klik, openen } from "./wissels.ts";
type Ev = { name: string; ph: string; ts: number; dur?: number; tid: number; pid: number; args: { data?: { type?: string; url?: string; functionName?: string }; beginData?: unknown } };
const browser = await chromium.launch();
for (const route of process.argv.slice(2)) {
  const { context, page, cdp } = await openen(browser);
  await page.goto(process.env.VAN || "/account");
  await page.waitForTimeout(5000);
  for (const ronde of ["eerste", "terug"]) {
    const evs: Ev[] = [];
    const neem = (e: { value: unknown[] }) => evs.push(...(e.value as Ev[]));
    cdp.on("Tracing.dataCollected", neem);
    await cdp.send("Tracing.start", { traceConfig: { includedCategories: ["devtools.timeline", "blink.user_timing", "disabled-by-default-devtools.timeline"] } });
    await klik(page, route);
    await page.waitForTimeout(2500);
    const klaar = new Promise((ok) => cdp.once("Tracing.tracingComplete", ok));
    await cdp.send("Tracing.end");
    await klaar;
    cdp.off("Tracing.dataCollected", neem);
    const klikEv = evs.filter((e) => e.name === "EventDispatch" && e.args.data?.type === "click").at(-1);
    if (!klikEv) { console.log("geen klik"); continue; }
    const mijn = evs.filter((e) => e.tid === klikEv.tid && e.pid === klikEv.pid && e.ts >= klikEv.ts && e.dur);
    const som: Record<string, number> = {};
    for (const n of ["UpdateLayoutTree", "Layout", "PrePaint", "Paint", "Layerize", "Commit", "FunctionCall", "EvaluateScript", "ParseHTML", "MajorGC", "MinorGC", "RunMicrotasks", "EventDispatch"]) som[n] = Math.round(mijn.filter((e) => e.name === n).reduce((a, e) => a + e.dur! / 1000, 0));
    const taken = mijn.filter((e) => /RunTask/.test(e.name) && e.dur! > 40_000).map((e) => `${Math.round((e.ts - klikEv.ts) / 1000)}+${Math.round(e.dur! / 1000)}`);
    const groot = mijn.filter((e) => ["UpdateLayoutTree", "Layout"].includes(e.name) && e.dur! > 12_000).map((e) => `${e.name === "Layout" ? "L" : "S"}@${Math.round((e.ts - klikEv.ts) / 1000)}+${Math.round(e.dur! / 1000)}`);
    console.log(route, ronde, "klik duurt", Math.round(klikEv.dur! / 1000), JSON.stringify(som), "\n   taken", taken.join(" "), "\n   stijl/indeling", groot.join(" "));
    if (ronde === "eerste") { await klik(page, process.env.VAN || "/account"); await page.waitForTimeout(2500); }
  }
  await context.close();
}
await browser.close();
