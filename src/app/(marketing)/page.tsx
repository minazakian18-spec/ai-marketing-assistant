import type { Metadata } from "next";
import { Hero } from "@/components/marketing/hero";
import { Faq, homeFaq } from "@/components/marketing/faq";
import { BrandHubFeature } from "@/components/marketing/brand-hub-feature";
import { OfferBanner } from "@/components/marketing/offer-banner";
import { HashScroll } from "@/components/marketing/hash-scroll";
import { HomeAllInOne, HomeAudiences, HomeControl, HomeCta, HomePricing, HomeProduct, HomeProof, HomeWorkspace } from "@/components/marketing/home-sections";
import { pageMetadata, structuredData } from "@/lib/site";
import "../home-showcase.css";
import "../marketing-theme.css";
import "../home.css";

export const metadata: Metadata = pageMetadata({
  title: "Mafix — AI-marketingsoftware voor reviews, Instagram en e-mail",
  absoluteTitle: true,
  description:
    "Mafix is je AI-marketingassistent voor kleine en middelgrote bedrijven. Beantwoord Google-reviews, maak en plan Instagram-content en verstuur e-mailcampagnes vanuit één werkruimte.",
  path: "/",
});

// Homepage (December 2026): one message per section, the product as the
// visual, and only real proof. Anchor ids used by the menu and footer:
// product, hoe-het-werkt, brand-hub, werkruimte, functies, integraties,
// voor-wie, alles-in-een, prijzen, faq.
export default function MarketingHome() {
  return (
    <main className="home">
      <script
        type="application/ld+json"
        // Static, server-generated JSON (no user input); "<" is escaped.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData()).replace(/</g, "\\u003c") }}
      />
      <HashScroll />
      <Hero />
      <OfferBanner />
      <HomeProof />
      <HomeProduct />
      <HomeControl />
      <BrandHubFeature />
      <HomeWorkspace />
      <HomeAudiences />
      <HomeAllInOne />
      <HomePricing />
      <Faq layout="split" items={homeFaq} allLink />
      <HomeCta />
    </main>
  );
}
