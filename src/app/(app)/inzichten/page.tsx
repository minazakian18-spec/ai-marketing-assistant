"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { ResearchSection } from "@/components/research/research-section";
import { Goals, NextActions, ResultBlocks, useInsightBlocks } from "@/components/research/marketing-results";
import { useWorkspace } from "@/components/workspace-provider";
import { PageLayout } from "@/components/page-layout";
import { GoogleAnalytics } from "@/components/insights/google-analytics";
import { AdsInsights, ReviewInsights } from "@/components/insights/channel-tabs";
import { GOOGLE_EXTRAS } from "@/lib/google-extras";
import "../../research.css";
import "../../insights.css";

// Inzichten in tabs: one source per tab, so each page stays readable. Only
// measured figures are shown; a tab without a connection explains what is
// missing. The measured blocks load once; Google Analytics, Google Ads and
// reviews load only when their tab is open.
const TABS = [
  ["algemeen", "Algemeen"],
  ["website", "Website"],
  ["email", "E-mail"],
  ["social", "Social media"],
  ["ads", "Google Ads"],
  ["reviews", "Reviews"],
  ["ai", "AI-inzichten"],
] as const;
type Tab = (typeof TABS)[number][0];
const SHOWN = TABS.filter(([id]) => GOOGLE_EXTRAS || id !== "ads");

function InsightsPage() {
  const { ready } = useWorkspace();
  const raw = useSearchParams().get("tab");
  const tab: Tab = (SHOWN.find(([id]) => id === raw)?.[0] || "algemeen") as Tab;
  const { blocks, error, generatedAt, retry } = useInsightBlocks();
  if (!ready)
    return (
      <PageLayout title="Inzichten" subtitle="Ontdek hoe je marketing presteert en waar je kunt groeien.">
        <p role="status">Inzichten laden…</p>
      </PageLayout>
    );
  const props = { blocks, error, generatedAt, retry };
  return (
    <PageLayout title="Inzichten" subtitle="Ontdek hoe je marketing presteert en waar je kunt groeien." className="ins">
      <nav className="ws-tabs ins-tabs" aria-label="Inzichten onderdelen">
        {SHOWN.map(([id, label]) => (
          <Link key={id} href={"/inzichten?tab=" + id} aria-current={tab === id ? "page" : undefined} scroll={false}>
            {label}
          </Link>
        ))}
      </nav>
      <div className="workspace-tab-enter" key={tab}>
        {tab === "algemeen" && (
          <>
            <NextActions {...props} />
            <ResultBlocks {...props} title="In het kort" />
            <Goals {...props} />
          </>
        )}
        {tab === "website" && (
          <>
            {GOOGLE_EXTRAS && <GoogleAnalytics />}
            <ResultBlocks {...props} only={["search"]} title="Zoekresultaten in Google" brand="search_console" />
          </>
        )}
        {tab === "email" && (
          <>
            <ResultBlocks {...props} only={["email"]} title="E-mailcampagnes" />
            <p className="ins-note">Alleen campagnes die via Mafix zijn verstuurd tellen mee. Gewone Gmail-berichten zijn geen marketingcampagnes en worden hier niet gemeten.</p>
          </>
        )}
        {tab === "social" && <ResultBlocks {...props} only={["instagram", "activity"]} title="Social media" />}
        {GOOGLE_EXTRAS && tab === "ads" && <AdsInsights />}
        {tab === "reviews" && <ReviewInsights />}
        {tab === "ai" && (
          <>
            <p className="ins-note">AI-inzichten zijn een interpretatie door Mafix van je gemeten gegevens en openbare informatie. Controleer ze voordat je er beslissingen op baseert.</p>
            <ResearchSection />
          </>
        )}
      </div>
    </PageLayout>
  );
}

export default function Insights() {
  return (
    <Suspense fallback={<p role="status">Inzichten laden…</p>}>
      <InsightsPage />
    </Suspense>
  );
}
