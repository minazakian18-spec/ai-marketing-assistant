import { BrandIcon, BRAND_LABEL, type Brand } from "@/components/brand-icon";

// The logo of the platform where figures really come from, next to a page or
// section title (Inzichten). Not for table rows or tabs: there the text says
// enough. Decorative next to a title that already names the source, so it is
// hidden from screen readers unless `label` is set.

/** Insight block ids and sources mapped to their platform; Mavix's own data (activity, e-mail via Mavix) has no logo. */
const SOURCE_BRAND: Record<string, Brand> = {
  search: "search_console",
  "Google Search Console": "search_console",
  reviews: "google_reviews",
  "Google Bedrijfsprofiel": "google_reviews",
  instagram: "instagram",
  Instagram: "instagram",
  facebook: "facebook",
  ads: "google_ads",
  "Google Ads": "google_ads",
  analytics: "google_analytics",
  "Google Analytics": "google_analytics",
};
export const sourceBrand = (source?: string | null): Brand | null => (source ? SOURCE_BRAND[source] || null : null);

export function PlatformLogo({ brand, size = 18, label = false }: { brand: Brand | null; size?: number; label?: boolean }) {
  if (!brand) return null;
  return (
    <span className="platform-logo" aria-hidden={label ? undefined : true}>
      <BrandIcon brand={brand} size={size} title={label ? BRAND_LABEL[brand] : ""} />
    </span>
  );
}
