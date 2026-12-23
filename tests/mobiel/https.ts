// Zet https voor de lokale testserver:
//   node --experimental-strip-types tests/mobiel/https.ts 3131 3441
// De app vraagt de browser om alles via https te laden. Chromium maakt voor
// localhost een uitzondering, WebKit (Safari) niet. Zo hoeft de beveiliging
// van de app niet uit voor de test. Het certificaat is tijdelijk.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";

const van = Number(process.argv[2] || 3131);
const naar = Number(process.argv[3] || 3441);
const map = mkdtempSync(join(tmpdir(), "mafix-test-"));
execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-subj", "/CN=localhost", "-keyout", join(map, "sleutel.pem"), "-out", join(map, "cert.pem")], { stdio: "ignore" });
const key = readFileSync(join(map, "sleutel.pem"));
const cert = readFileSync(join(map, "cert.pem"));
rmSync(map, { recursive: true });

const agent = new http.Agent({ keepAlive: true });
https
  .createServer({ key, cert }, (vraag, antwoord) => {
    const door = http.request({ host: "localhost", port: van, method: vraag.method, path: vraag.url, headers: { ...vraag.headers, "x-forwarded-proto": "https" }, agent }, (r) => {
      antwoord.writeHead(r.statusCode || 502, r.headers);
      r.pipe(antwoord);
    });
    door.on("error", () => (antwoord.headersSent ? antwoord.destroy() : antwoord.writeHead(502).end()));
    vraag.pipe(door);
  })
  .listen(naar, "localhost", () => console.log(`https://localhost:${naar} -> ${van}`));
