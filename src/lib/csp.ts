// Content Security Policy per request (called by src/proxy.ts). Next.js puts
// the nonce on its own scripts when it sees this header on the request.
//
// Two layers:
//   enforced     base-uri, object-src, frame-ancestors, form targets: the fixed
//                header in next.config.ts, for every response;
//   report-only  the strict policy with nonces, set here. CSP_MODE=enforce makes
//                that one binding after the reports in production were checked.
// Never send a second enforced policy without a nonce from the proxy: Next.js
// copies proxy response headers to the request and would read the nonce there.
// 'unsafe-inline' for styles only: React style attributes need it. Images also
// come from Supabase Storage, Google and Meta (profile photos, posts).

export const cspNonce = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  return btoa(String.fromCharCode(...bytes));
};
const origin = (value: string | undefined) => {
  try {
    return new URL(value || "").origin;
  } catch {
    return "";
  }
};
export function cspHeaders(nonce: string, o: { dev?: boolean; supabaseUrl?: string; enforce?: boolean } = {}): Record<string, string> {
  const storage = origin(o.supabaseUrl);
  const base = ["base-uri 'self'", "object-src 'none'", "frame-ancestors 'self'", "form-action 'self' https:", ...(o.dev ? [] : ["upgrade-insecure-requests"])];
  const strict = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${o.dev ? " 'unsafe-eval'" : ""}`,
    "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    `media-src 'self' data: blob: https:`,
    `connect-src 'self'${storage ? " " + storage : ""}${o.dev ? " ws: http://localhost:*" : ""}`,
    `frame-src 'self' blob:${storage ? " " + storage : ""}`,
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    ...base,
  ].join("; ");
  const report = "; report-uri /api/csp-report";
  return o.enforce
    ? { "Content-Security-Policy": strict + report }
    : { "Content-Security-Policy-Report-Only": strict.replace("; upgrade-insecure-requests", "") + report };
}
