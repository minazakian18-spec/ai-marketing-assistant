import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Inter } from "next/font/google";
import { SITE_DESCRIPTION, SITE_NAME, pageMetadata, siteUrl } from "@/lib/site";
import "./globals.css";
import "./brand.css";
import "./typography.css";
import "./fx.css";
import "./fx-app.css";
// One typeface for the whole product. Inter's optical-size axis gives large
// headings its display cut automatically (font-optical-sizing: auto), so no
// second display font is loaded. next/font self-hosts it with a size-adjusted
// fallback, so text does not shift when the font arrives.
const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
  axes: ["opsz"],
});

// Defaults for every page. Icons come from the app/ file conventions
// (favicon.ico, icon.svg, apple-icon.png) and the web manifest.
// Altijd vers renderen: zo bewaart de CDN geen oude HTML die na een deploy
// naar CSS- en JS-bestanden verwijst die niet meer bestaan (kale pagina).
export const dynamic = "force-dynamic";

// Vangnet: laadt een /_next/-bestand niet (oude pagina na een update), dan
// één keer automatisch herladen met een verse URL in plaats van een kale pagina.
const STALE_GUARD = `(function(){var k="mafix-stale-reload";addEventListener("error",function(e){var t=e.target;if(!t||!t.tagName)return;var u=t.href||t.src||"";if(u.indexOf("/_next/")<0)return;try{var l=+sessionStorage.getItem(k)||0;if(Date.now()-l<60000)return;sessionStorage.setItem(k,String(Date.now()))}catch(_){}var q=new URL(location.href);q.searchParams.set("v",Date.now().toString(36));location.replace(q.toString())},true)})();`;

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  ...pageMetadata({ title: "Mafix — AI-marketingsoftware voor ondernemers", description: SITE_DESCRIPTION, path: "/", absoluteTitle: true }),
  title: { default: "Mafix — AI-marketingsoftware voor ondernemers", template: "%s | Mafix" },
  alternates: undefined,
  applicationName: SITE_NAME,
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#6d28d9",
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const nonce = (await headers()).get("x-nonce") || undefined;
  return (
    <html lang="nl" className={inter.variable} data-scroll-behavior="smooth">
      <head>
        {/* The browser hides the nonce attribute after loading, so React may not compare it. */}
        <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: STALE_GUARD }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
