import { expect, test, type Browser } from "@playwright/test";
import { echtAccount } from "../nabootsing.ts";
import { afschermen, open, stil, testmodus } from "../openen.ts";
import { appSchermen, losseSchermen, marketingSchermen } from "../schermen.ts";

// De telefoonversie en de marketingsite zijn gelijk aan een andere versie,
// bijvoorbeeld `main`. Start die op een eigen poort en geef het adres mee:
//   BASIS=http://localhost:3132 npm run test:mobiel -- gelijk
// De app op de computer heeft eigen tests (tests/computer).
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
const app = [...appSchermen, ...losseSchermen];
const groepen = [
  { maat: { width: 1440, height: 900 }, schermen: marketingSchermen },
  { maat: { width: 1024, height: 768 }, schermen: marketingSchermen },
  { maat: { width: 390, height: 844 }, schermen: [...app, ...marketingSchermen] },
  { maat: { width: 768, height: 1024 }, schermen: app },
];
for (const { maat, schermen } of groepen)
  for (const s of schermen)
    test(`${maat.width} ${s.naam}`, async ({ browser, page, baseURL }) => {
      const account = !LOS.includes(s.naam) && !marketingSchermen.includes(s);
      const [nieuw, oud] = await Promise.all([foto(browser, baseURL!, s.pad, maat, account), foto(browser, basis, s.pad, maat, account)]);
      const anders = await page.evaluate(async ({ fotos, schuif }) => {
        const [a, b] = await Promise.all(
          fotos.map(async (src) => {
            const i = new Image();
            i.src = src;
            await i.decode();
            const c = document.createElement("canvas");
            [c.width, c.height] = [i.width, i.height];
            const x = c.getContext("2d")!;
            x.drawImage(i, 0, 0);
            return { d: x.getImageData(0, 0, i.width, i.height).data, rij: i.width * 4 };
          }),
        );
        if (a.d.length !== b.d.length) return -1;
        const gelijk = (i: number, j: number) => j >= 0 && j < b.d.length && Math.max(Math.abs(a.d[i] - b.d[j]), Math.abs(a.d[i + 1] - b.d[j + 1]), Math.abs(a.d[i + 2] - b.d[j + 2])) <= 12;
        let n = 0;
        for (let i = 0; i < a.d.length; i += 4) if (!gelijk(i, i) && !(schuif && (gelijk(i, i - a.rij) || gelijk(i, i + a.rij)))) n++;
        return n;
      // In de app mag een regel door afronding één beeldpunt hoger of lager staan
      // (lange lijsten tekenen alleen wat in beeld is). Marketing: helemaal gelijk.
      }, { fotos: [nieuw, oud], schuif: !marketingSchermen.includes(s) });
      // Een paar beeldpunten langs een letterrand kan per keer verschillen.
      expect(anders, "aantal andere beeldpunten").toBeLessThanOrEqual(10);
      expect(anders).toBeGreaterThanOrEqual(0);
    });
