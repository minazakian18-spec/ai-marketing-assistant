import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { AuthShell } from "@/components/auth/auth-shell";
import { DemoContact } from "@/components/auth/demo-contact";

export const metadata: Metadata = { title: "Aanvraag ontvangen", robots: { index: false, follow: false } };

export default async function ThanksPage({ searchParams }: { searchParams: Promise<{ type?: string; trial?: string }> }) {
  const { type, trial } = await searchParams;
  const demo = type === "demo";
  const trialRequested = trial === "1" && !demo;
  return (
    <AuthShell
      title={demo ? "Bedankt voor je demo-aanvraag!" : "Bedankt voor uw aanvraag!"}
      subtitle={demo ? "We nemen binnen twee werkdagen contact met je op om een moment af te spreken." : "Wij hebben uw aanvraag voor Mafix ontvangen."}
      visualTitle="Wat gebeurt er nu?"
      visualBody={
        demo
          ? "We plannen samen een demo. Na de demo kun je een account aanvragen; we beoordelen elke aanvraag persoonlijk."
          : trialRequested
            ? "We beoordelen je aanvraag persoonlijk. Na goedkeuring maak je een account aan en start je 30 dagen gratis, zonder betaalgegevens. Daarna stopt de proefmaand vanzelf."
            : "We beoordelen je aanvraag persoonlijk. Na goedkeuring maak je je account aan en kies je een abonnement; daarna activeren we je werkruimte."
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
            <p>Uw aanvraag wordt momenteel beoordeeld. Zodra de controle is afgerond, ontvangt u van ons bericht per e-mail.</p>
            <p>{trialRequested ? "Je hoeft nu niets te betalen. Na goedkeuring kun je de gratis proefmaand starten." : "Er is niets afgeschreven: betalen gebeurt pas na goedkeuring."}</p>
          </>
        )}
      </div>
    </AuthShell>
  );
}
