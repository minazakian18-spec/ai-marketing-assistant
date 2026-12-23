import { expect, test, type Browser } from "@playwright/test";
import { echtAccount } from "../nabootsing.ts";
import { afschermen, open, stil, testmodus } from "../openen.ts";
import { appSchermen, losseSchermen, marketingSchermen } from "../schermen.ts";

// De computerversie en de marketingsite zijn gelijk aan een andere versie,
// bijvoorbeeld `main`. Start die op een eigen poort en geef het adres mee:
//   BASIS=http://localhost:3132 npm run test:mobiel -- computer
const basis = process.env.BASIS || "";
test.skip(!basis, "Geef met BASIS het adres van de versie waarmee je wilt vergelijken.");

async function foto(browser: Browser, base: string, pad: string, viewport: { width: number; height: number }, account: boolean) {
  const context = await browser.newContext({ baseURL: base, viewport, isMobile: viewport.width < 1024, hasTouch: viewport.width < 1024 });
  await afschermen(context, base);
  if (account) {
    await testmodus(context, base);
    await echtAccount(context, base);
  }
  const page = await context.newPage();
  await stil(page);
  await open(page, pad);
  // Sommige pagina's schuiven nog even na het laden: wacht tot het beeld stilstaat.
  const maak = () => page.screenshot({ animations: "disabled", caret: "hide" });
  let beeld = await maak();
  for (let i = 0; i < 10; i++) {
    await page.waitForTimeout(300);
    const volgende = await maak();
    if (volgende.equals(beeld)) break;
    beeld = volgende;
  }
  await context.close();
  return "data:image/png;base64," + beeld.toString("base64");
}

const LOS = losseSchermen.map((s) => s.naam);
const groepen = [
  { maat: { width: 1440, height: 900 }, schermen: [...appSchermen, ...losseSchermen, ...marketingSchermen] },
  { maat: { width: 1024, height: 768 }, schermen: [...appSchermen, ...losseSchermen, ...marketingSchermen] },
  // De marketingsite is ook op de telefoon niet aangepast.
  { maat: { width: 390, height: 844 }, schermen: marketingSchermen },
];
for (const { maat, schermen } of groepen)
  for (const s of schermen)
    test(`${maat.width} ${s.naam}`, async ({ browser, page, baseURL }) => {
      const account = !LOS.includes(s.naam) && !marketingSchermen.includes(s);
      const [nieuw, oud] = await Promise.all([foto(browser, baseURL!, s.pad, maat, account), foto(browser, basis, s.pad, maat, account)]);
      const anders = await page.evaluate(async (fotos) => {
        const [a, b] = await Promise.all(
          fotos.map(async (src) => {
            const i = new Image();
            i.src = src;
            await i.decode();
            const c = document.createElement("canvas");
            [c.width, c.height] = [i.width, i.height];
            const x = c.getContext("2d")!;
            x.drawImage(i, 0, 0);
            return x.getImageData(0, 0, i.width, i.height).data;
          }),
        );
        if (a.length !== b.length) return -1;
        let n = 0;
        for (let i = 0; i < a.length; i += 4) if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 12) n++;
        return n;
      }, [nieuw, oud]);
      // Een paar beeldpunten langs een letterrand kan per keer verschillen.
      expect(anders, "aantal andere beeldpunten").toBeLessThanOrEqual(10);
      expect(anders).toBeGreaterThanOrEqual(0);
    });
