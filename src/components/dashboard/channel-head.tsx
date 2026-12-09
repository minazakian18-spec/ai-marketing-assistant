import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { BrandIcon } from "@/components/brand-icon";

// Title row of a compact channel card on the dashboard: logo, name, link.
export function ChannelHead({ brand, title, href, link }: { brand: "google_reviews" | "instagram"; title: string; href: string; link: string }) {
  return (
    <header className="dash-channel-head">
      <span className="dash-channel-logo" aria-hidden="true">
        <BrandIcon brand={brand} size={18} />
      </span>
      <h2>{title}</h2>
      <Link className="text-link dash-link" href={href}>
        {link} <ArrowUpRight size={14} aria-hidden="true" />
      </Link>
    </header>
  );
}
