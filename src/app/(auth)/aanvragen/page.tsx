import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { ApplicationForm } from "@/components/auth/application-form";
import { pricingPlans, type PricingPlan } from "@/lib/pricing-data";

export const metadata: Metadata = { title: "Toegang aanvragen", robots: { index: false, follow: true } };

export default async function ApplyPage({ searchParams }: { searchParams: Promise<{ plan?: string }> }) {
  const { plan } = await searchParams;
  const initial = pricingPlans.find((p) => p.id === plan)?.id as PricingPlan["id"] | undefined;
  return (
    <AuthShell
      title="Vraag toegang aan"
      subtitle="Kies een pakket en vertel kort over je bedrijf. We beoordelen elke aanvraag persoonlijk."
      visualTitle="Zo werkt aanvragen."
      visualBody="1. Je dient je aanvraag in. 2. We plannen een kennismaking of demo. 3. Je maakt een account aan met hetzelfde e-mailadres. 4. Je krijgt toegang zodra we je aanvraag hebben goedgekeurd."
      footer={
        <p className="mkt-auth-footer-link">
          Liever eerst zien hoe het werkt? <Link href="/demo">Demo aanvragen</Link> · Al een account? <Link href="/login">Inloggen</Link>
        </p>
      }
    >
      <ApplicationForm kind="application" initialPlan={initial} />
    </AuthShell>
  );
}
