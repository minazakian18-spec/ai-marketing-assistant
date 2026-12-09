import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import https from "node:https";
import { HttpError } from "./access";
import { isPublicAddress } from "./safe-fetch";

// Downloads a provider result (a finished video) as bytes, with the same
// network rules as safe-fetch.ts: https on port 443 only, no credentials in
// the URL, every resolved address must be public, the connection is pinned
// to the validated address (no DNS rebinding), every redirect is checked
// again (max 3), plus a size cap, a content-type check and a timeout.
// URLs only ever come from a provider's API response, never from a user.

async function publicAddress(host: string) {
  if (/^(localhost|.*\.local|.*\.internal)$/i.test(host)) throw new HttpError(502, "Het bestandsadres van de provider is niet bereikbaar.");
  const all = isIP(host) ? [{ address: host, family: isIP(host) }] : await lookup(host, { all: true, verbatim: true }).catch(() => []);
  if (!all.length || all.some((a) => !isPublicAddress(a.address))) throw new HttpError(502, "Het bestandsadres van de provider is niet bereikbaar.");
  return all[0];
}

export function checkMediaUrl(raw: string) {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new HttpError(502, "De provider gaf een ongeldig bestandsadres terug.");
  }
  if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443")) throw new HttpError(502, "De provider gaf een onveilig bestandsadres terug.");
  return u;
}

type Hop = { status: number; location?: string; type: string; data?: Buffer };

function get(url: URL, addr: { address: string; family: number }, o: { maxBytes: number; accept: RegExp; deadline: number }) {
  return new Promise<Hop>((resolve, reject) => {
    const req = https.request(
      {
        hostname: url.hostname,
        port: 443,
        path: url.pathname + url.search,
        method: "GET",
        servername: isIP(url.hostname) ? undefined : url.hostname,
        lookup: (_h, options, cb) => {
          if ((options as { all?: boolean } | undefined)?.all) (cb as (e: null, a: { address: string; family: number }[]) => void)(null, [addr]);
          else (cb as (e: null, a: string, f: number) => void)(null, addr.address, addr.family);
        },
        timeout: Math.max(1000, o.deadline - Date.now()),
      },
      (res) => {
        const status = res.statusCode || 0;
        const type = String(res.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
        if (status >= 300 && status < 400) {
          res.resume();
          return resolve({ status, location: res.headers.location, type });
        }
        if (status !== 200) {
          res.resume();
          return reject(new HttpError(502, "Het resultaat kon niet worden opgehaald."));
        }
        if (!o.accept.test(type)) {
          res.resume();
          return reject(new HttpError(502, "De provider gaf een onverwacht bestandstype terug."));
        }
        if (Number(res.headers["content-length"] || 0) > o.maxBytes) {
          res.destroy();
          return reject(new HttpError(413, "Het resultaat is groter dan 50 MB en past niet in de Bibliotheek."));
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (c: Buffer) => {
          size += c.length;
          if (size > o.maxBytes) {
            res.destroy();
            reject(new HttpError(413, "Het resultaat is groter dan 50 MB en past niet in de Bibliotheek."));
            return;
          }
          chunks.push(c);
        });
        res.on("end", () => resolve({ status, type, data: Buffer.concat(chunks) }));
        res.on("error", () => reject(new HttpError(502, "Het resultaat kon niet worden opgehaald.")));
      },
    );
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", (e) => reject(e instanceof HttpError ? e : new HttpError(504, "Het resultaat kon niet op tijd worden opgehaald. Mavix probeert het opnieuw.")));
    req.end();
  });
}

export async function downloadMedia(raw: string, o: { maxBytes: number; accept: RegExp; timeoutMs?: number }) {
  const deadline = Date.now() + (o.timeoutMs ?? 120_000);
  let url = checkMediaUrl(raw);
  for (let hop = 0; hop < 4; hop++) {
    const r = await get(url, await publicAddress(url.hostname), { ...o, deadline });
    if (r.status >= 300 && r.status < 400) {
      if (!r.location) throw new HttpError(502, "Het resultaat kon niet worden opgehaald.");
      url = checkMediaUrl(new URL(r.location, url).toString());
      continue;
    }
    return { data: r.data!, mime: r.type };
  }
  throw new HttpError(502, "Te veel doorverwijzingen bij het ophalen van het resultaat.");
}
