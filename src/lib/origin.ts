// CSRF origin check. The site is served on more than one domain (mafix.nl
// and the Hostinger address), so besides APP_URL a page on the domain that
// received the request is accepted: another website cannot set the Host
// header of a browser request. ALLOWED_ORIGINS (comma-separated) adds more.
export function originAllowed(origin: string | null, o: { appUrl: string; host?: string | null; extra?: string; production: boolean }) {
  if (!origin) return false;
  const allowed = new Set([o.appUrl]);
  for (const e of (o.extra || "").split(",")) {
    try {
      if (e.trim()) allowed.add(new URL(e.trim()).origin);
    } catch {
      // ignore malformed entries
    }
  }
  const host = (o.host || "").split(",")[0].trim().toLowerCase();
  if (host && /^[a-z0-9.-]+(:\d+)?$/.test(host)) allowed.add((o.production ? "https:" : new URL(o.appUrl).protocol) + "//" + host);
  return allowed.has(origin);
}
