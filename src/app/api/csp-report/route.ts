// Reports of the Content Security Policy (src/lib/csp.ts). Public by nature:
// browsers send them without a session. Nothing is stored; one log line with
// the directive and the blocked host, never the full address (it can contain
// tokens) or page content. At most 30 lines a minute per process.
let windowStart = 0;
let lines = 0;
const host = (v: unknown) => {
  const s = String(v || "").slice(0, 300);
  try {
    return new URL(s).host || s.slice(0, 20);
  } catch {
    return /^[a-z-]{1,20}$/.test(s) ? s : "unknown";
  }
};
export async function POST(request: Request) {
  const done = () => new Response(null, { status: 204 });
  if (Date.now() - windowStart > 60_000) [windowStart, lines] = [Date.now(), 0];
  if (++lines > 30) return done();
  try {
    const text = await request.text();
    if (text.length > 16_384) return done();
    const r = (JSON.parse(text) as { "csp-report"?: Record<string, unknown> })["csp-report"];
    if (!r) return done();
    const directive = String(r["effective-directive"] || r["violated-directive"] || "").split(" ")[0];
    console.warn(JSON.stringify({ event: "csp_report", directive: /^[a-z-]{1,30}$/.test(directive) ? directive : "unknown", blocked: host(r["blocked-uri"]), page: (() => { try { return new URL(String(r["document-uri"])).pathname.replace(/[0-9a-f-]{16,}/gi, "…").slice(0, 80); } catch { return "unknown"; } })() }));
  } catch {
    // Not a report: ignore.
  }
  return done();
}
