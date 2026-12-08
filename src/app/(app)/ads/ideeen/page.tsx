"use client";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { BrandIcon } from "@/components/brand-icon";
import { AdsIdeas } from "@/components/ads/ads-ideas";

export default function AdsIdeasPage() {
  return (
    <div className="ads">
      <Link href="/ads" className="text-link adi-back">
        <ArrowLeft size={14} aria-hidden="true" /> Google Ads
      </Link>
      <header className="ads-hero">
        <span className="ads-logo" aria-hidden="true">
          <BrandIcon brand="google_ads" size={28} />
        </span>
        <div className="ads-hero-text">
          <h1>Nieuwe advertentie-ideeën</h1>
          <p>Mavix denkt als Google Ads-specialist mee: wat werkt, wat beter kan en welke nieuwe campagnes kansrijk zijn. Jij beslist wat je toepast.</p>
        </div>
      </header>
      <AdsIdeas />
    </div>
  );
}
