import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { AuthShell } from "@/components/auth/auth-shell";
import { NO_ACCESS_TEXT } from "@/lib/access-state";
import { DemoContact } from "@/components/auth/demo-contact";

export const metadata: Metadata = { title: "Aanvraag ontvangen", robots: { index: false, follow: false } };

export default async function ThanksPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const { type } = await searchParams;
  const demo = type === "demo";
  return (
    <AuthShell
      title={demo ? "Bedankt voor je demo-aanvraag!" : "Bedankt voor je aanvraag!"}
      subtitle={demo ? "We nemen binnen twee werkdagen contact met je op om een moment af te spreken." : NO_ACCESS_TEXT}
      visualTitle="Wat gebeurt er nu?"
      visualBody={
        demo
          ? "We plannen samen een demo. Na de demo kun je een account aanvragen; we beoordelen elke aanvraag persoonlijk."
          : "We beoordelen elke aanvraag persoonlijk. Maak alvast een account aan met hetzelfde e-mailadres; je kunt Mafix gebruiken zodra we je toegang hebben gegeven."
      }
      footer={
        <p className="mkt-auth-footer-link">
          <Link href="/">Terug naar de website</Link>
        </p>
      }
    >
      <div className="mkt-thanks" role="status">
        <CheckCircle2 size={28} aria-hidden="true" />
        {demo ? (
          <>
            <p>Je ontvangt een bevestiging per e-mail. Er is nog niets afgesproken; wij nemen contact met je op.</p>
            <p>Wil je niet wachten? Bel ons of plan zelf een moment.</p>
            <DemoContact compact />
          </>
        ) : (
          <>
            <p>Nog geen account? <Link href="/register">Maak er een aan</Link> met hetzelfde e-mailadres.</p>
            <p>Er is niets afgeschreven: betalen gebeurt pas na goedkeuring.</p>
          </>
        )}
      </div>
    </AuthShell>
  );
}
