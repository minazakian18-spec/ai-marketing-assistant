"use client";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { BrandIcon } from "@/components/brand-icon";
import { AdsIdeas } from "@/components/ads/ads-ideas";
import { PageLayout } from "@/components/page-layout";

export default function AdsIdeasPage() {
  return (
    <PageLayout
      title="Nieuwe advertentie-ideeën"
      subtitle="Mavix denkt mee als Google Ads-specialist. Jij beslist wat je toepast."
      back={{ href: "/ads", label: "Google Ads" }}
      className="ads"
    >
      <AdsIdeas />
    </PageLayout>
  );
}
