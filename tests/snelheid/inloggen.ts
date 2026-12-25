import type { BrowserContext } from "@playwright/test";

// Een echte sessie bij de nagebootste inlogdienst (achterkant.mjs), in
// hetzelfde koekje als @supabase/ssr. De app controleert hem gewoon.
export const ACHTERKANT = process.env.ACHTERKANT || "http://127.0.0.1:5490";
export async function sessie(wie = "een", duur = 3600) {
  return (await (await fetch(`${ACHTERKANT}/test/sessie?wie=${wie}&duur=${duur}`)).json()) as { access_token: string; refresh_token: string };
}
export function koekjes(s: unknown, base: string) {
  const v = "base64-" + Buffer.from(JSON.stringify(s)).toString("base64url"), naam = "sb-127-auth-token";
  const delen = v.length > 3180 ? v.match(/.{1,3180}/g)!.map((d, i) => [`${naam}.${i}`, d]) : [[naam, v]];
  return delen.map(([name, value]) => ({ name, value, url: base, httpOnly: true, secure: true, sameSite: "Lax" as const }));
}
export async function inloggen(context: BrowserContext, base: string, wie = "een", duur = 3600) {
  const s = await sessie(wie, duur);
  await context.addCookies(koekjes(s, base));
  // Niets gaat naar buiten.
  const thuis = new URL(base).host;
  await context.route((u) => u.host !== thuis && u.protocol.startsWith("http"), (r) => r.abort());
  return s;
}
export const sql = (q: string) => fetch(`${ACHTERKANT}/test/sql`, { method: "POST", body: q });
