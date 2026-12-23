import type { Metadata } from "next";
import "../marketing.css";
import "../marketing-theme.css";
import "../mobile-auth.css";
import { MarketingFooter } from "@/components/marketing/footer";

// Account pages are reachable but not useful in search results.
export const metadata: Metadata = {
  title: { default: "Account | Mafix", template: "%s | Mafix" },
  robots: { index: false, follow: true },
};
export default function AuthLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // The footer (privacy, terms, data deletion) on every account page too.
  return (
    <div className="mkt">
      {children}
      <MarketingFooter />
    </div>
  );
}
