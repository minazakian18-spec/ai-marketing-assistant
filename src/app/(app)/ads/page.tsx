import { redirect } from "next/navigation";
import { AdsModule } from "@/components/ads/ads-module";
import { GOOGLE_EXTRAS } from "@/lib/google-extras";

// Google Ads: Overzicht, Advertentie-ideeën, Campagnes and Optimalisaties as tabs
// (components/ads/ads-module.tsx). Read-only: Mafix never creates or changes
// campaigns. Switched off until Google has approved the scope (google-extras.ts).
export default function AdsPage() {
  if (!GOOGLE_EXTRAS) redirect("/dashboard");
  return <AdsModule />;
}
