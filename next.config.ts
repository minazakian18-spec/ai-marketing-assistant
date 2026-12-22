import type { NextConfig } from "next";

// Legacy app URLs (bookmarks, old links, emails) keep working. Query strings
// such as ?tab=assist&post=… are passed through to the new route.
const legacyRoutes: [string, string][] = [
  ["/instagram-ai", "/social"],
  ["/ai-content", "/social"],
  ["/email-ai", "/email"],
  ["/review-ai", "/reviews"],
  ["/contentkalender", "/calendar"],
  // The Brand Hub used to live here.
  ["/bedrijfsprofiel", "/brand-hub"],
];

const legalRoutes: [string, string][] = [
  ["/legal/privacy", "/privacy"],
  ["/legal/voorwaarden", "/voorwaarden"],
  ["/legal/cookies", "/cookies"],
  ["/legal/avg", "/privacy"],
];

// Security headers on every response. Framing only by Mafix itself (no
// clickjacking); HTTPS remembered for a year. Pages get the full Content
// Security Policy with a nonce from src/proxy.ts; the one here is for files.
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Content-Security-Policy", value: "base-uri 'self'; object-src 'none'; frame-ancestors 'self'; form-action 'self' https:; upgrade-insecure-requests" },
  // Popups Mafix opens itself (Google, Meta) keep working; other sites get no handle on Mafix windows.
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Source maps are never published.
  productionBrowserSourceMaps: false,
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      {
        // HTML nooit lang in de CDN bewaren: na een deploy verwijst oude HTML
        // anders naar CSS-bestanden die niet meer bestaan (pagina zonder opmaak).
        source: "/((?!_next/static|_next/image|favicon|.*\\.(?:png|jpg|jpeg|svg|webp|ico|woff2?)$).*)",
        headers: [
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
          { key: "CDN-Cache-Control", value: "no-store" },
        ],
      },
    ];
  },
  experimental: {
    // Build workers (page-data collection and static generation). By default
    // Next uses one per CPU; on the shared Hostinger build host that was 63,
    // more threads than the host allows ("can't spawn worker thread"). Two
    // workers build reliably there; the build output is the same.
    cpus: 2,
  },
  async redirects() {
    return [
      ...legacyRoutes.map(([source, destination]) => ({
        source,
        destination,
        permanent: false,
      })),
      // The legal pages moved from /legal/* to short, stable URLs.
      ...legalRoutes.map(([source, destination]) => ({ source, destination, permanent: true })),
      // The logo file was renamed with the product (Mavix → Mafix); e-mails
      // already sent still point to the old file name.
      { source: "/mavix-mark.svg", destination: "/mafix-mark.svg", permanent: true },
    ];
  },
};

export default nextConfig;
