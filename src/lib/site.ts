// Public-site facts used for metadata, sitemap, robots and structured data.
// Only real, verifiable information: no ratings, reviews or invented
// company details.
import type { Metadata } from "next";
import { pricingPlans } from "./pricing-data";

export const SITE_NAME = "Mafix";

// Canonical origin. APP_URL is set in production (see .env.example) and is the
// only place the domain is configured. The fallback is the domain that is live
// today, so canonical URLs never point to localhost in a misconfigured build;
// change APP_URL (not this line) when mafix.nl goes live.
const FALLBACK_ORIGIN = "https://mavix.webbo-solutions.nl";
export function siteUrl() {
  try {
    return new URL(process.env.APP_URL || FALLBACK_ORIGIN).origin;
  } catch {
    return FALLBACK_ORIGIN;
  }
}

export const SITE_DESCRIPTION =
  "Mafix is AI-marketingsoftware voor kleine en middelgrote bedrijven: beantwoord Google-reviews, maak en plan Instagram-content en verstuur e-mailcampagnes vanuit één werkruimte.";

// Public pages that should be indexed (legal pages follow once their final
// text is published).
export const PUBLIC_PAGES: { path: string; priority: number; changeFrequency: "weekly" | "monthly" }[] = [
  { path: "/", priority: 1, changeFrequency: "weekly" },
  { path: "/pricing", priority: 0.8, changeFrequency: "monthly" },
  { path: "/faq", priority: 0.6, changeFrequency: "monthly" },
  { path: "/demo", priority: 0.7, changeFrequency: "monthly" },
  { path: "/privacy", priority: 0.3, changeFrequency: "monthly" },
  { path: "/voorwaarden", priority: 0.3, changeFrequency: "monthly" },
  { path: "/verwerkersovereenkomst", priority: 0.3, changeFrequency: "monthly" },
  { path: "/en/privacy", priority: 0.3, changeFrequency: "monthly" },
  { path: "/en/terms", priority: 0.3, changeFrequency: "monthly" },
  { path: "/cookies", priority: 0.2, changeFrequency: "monthly" },
  { path: "/gegevens-verwijderen", priority: 0.2, changeFrequency: "monthly" },
];

export function structuredData() {
  const url = siteUrl();
  return [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      "@id": url + "/#organization",
      name: SITE_NAME,
      url,
      logo: url + "/icon-512.png",
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      "@id": url + "/#website",
      name: SITE_NAME,
      url,
      inLanguage: "nl-NL",
      publisher: { "@id": url + "/#organization" },
    },
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: SITE_NAME,
      url,
      applicationCategory: "BusinessApplication",
      applicationSubCategory: "Marketingsoftware",
      operatingSystem: "Web",
      inLanguage: "nl-NL",
      description: SITE_DESCRIPTION,
      publisher: { "@id": url + "/#organization" },
      offers: pricingPlans.map((p) => ({
        "@type": "Offer",
        name: p.name,
        price: p.monthlyPrice,
        priceCurrency: "EUR",
        priceSpecification: {
          "@type": "UnitPriceSpecification",
          price: p.monthlyPrice,
          priceCurrency: "EUR",
          unitText: "maand",
          valueAddedTaxIncluded: false,
        },
        url: url + "/pricing",
      })),
    },
  ];
}

const OG_IMAGE = { url: "/opengraph-image", width: 1200, height: 630, alt: "Mafix — AI-marketingsoftware voor ondernemers" };

// Complete page metadata. Next.js replaces (not merges) openGraph/twitter
// objects per page, so every public page sets the full set here.
export function pageMetadata({ title, description, path, absoluteTitle = false }: { title: string; description: string; path: string; absoluteTitle?: boolean }): Metadata {
  const full = absoluteTitle ? title : `${title} | ${SITE_NAME}`;
  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", siteName: SITE_NAME, locale: "nl_NL", url: path, title: full, description, images: [OG_IMAGE] },
    twitter: { card: "summary_large_image", title: full, description, images: [OG_IMAGE.url] },
  };
}