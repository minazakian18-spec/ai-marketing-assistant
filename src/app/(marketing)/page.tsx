import type { Metadata } from "next";
import { Hero } from "@/components/marketing/hero";
import { PartnersStrip } from "@/components/marketing/partners-strip";
import { Testimonials } from "@/components/marketing/testimonials";
import { CoreProducts } from "@/components/marketing/core-products";
import { HowItWorks } from "@/components/marketing/how-it-works";
import { Audiences } from "@/components/marketing/audiences";
import { PricingNewTrending } from "@/components/marketing/pricing-new-trending";
import { IntegrationsStrip } from "@/components/marketing/integrations-strip";
import { FinalCta } from "@/components/marketing/final-cta";
import { OnboardingSteps } from "@/components/marketing/onboarding-steps";
import { Faq } from "@/components/marketing/faq";
import { WorkspaceShowcase } from "@/components/marketing/workspace-showcase";
import { BrandHubFeature } from "@/components/marketing/brand-hub-feature";
import { FeaturesShowcase } from "@/components/marketing/features-showcase";
import { HashScroll } from "@/components/marketing/hash-scroll";
import { pageMetadata, structuredData } from "@/lib/site";
import "../home-showcase.css";
import "../marketing-theme.css";

export const metadata: Metadata = pageMetadata({
  title: "Mavix — AI-marketingsoftware voor reviews, Instagram en e-mail",
  absoluteTitle: true,
  description:
    "Mavix is je AI-marketingassistent voor kleine en middelgrote bedrijven. Beantwoord Google-reviews, maak en plan Instagram-content en verstuur e-mailcampagnes vanuit één werkruimte.",
  path: "/",
});

export default function MarketingHome() {
  return (
    <main>
      <script
        type="application/ld+json"
        // Static, server-generated JSON (no user input); "<" is escaped.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData()).replace(/</g, "\\u003c") }}
      />
      <HashScroll />
      <Hero />
      <PartnersStrip />
      {/* Renders only once a real, approved quote is filled in (components/marketing/testimonials.tsx). */}
      <Testimonials />
      <Audiences />
      <CoreProducts />
      <HowItWorks />
      <WorkspaceShowcase />
      <BrandHubFeature />
      <FeaturesShowcase />
      <IntegrationsStrip />
      <PricingNewTrending />
      <OnboardingSteps />
      <Faq />
      <FinalCta />
    </main>
  );
}
