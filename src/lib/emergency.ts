// Emergency controls: which parts of Mafix can be switched off (shared by the
// server checks and Beheer). See docs/security/INCIDENT_RESPONSE.md.
export const CONTROLS = [
  { id: "ai", label: "AI-generatie", effect: "Er worden geen nieuwe AI-teksten, beelden, video's of stemmen gemaakt." },
  { id: "social", label: "Publiceren op social media", effect: "Er gaan geen posts naar Instagram of Facebook, ook niet handmatig." },
  { id: "email", label: "Campagnes en Gmail versturen", effect: "Er gaan geen campagnes, testmails of antwoorden uit. Accountmails (zoals een beveiligingsmelding) blijven werken." },
  { id: "reviews", label: "Reviewantwoorden", effect: "Er worden geen antwoorden op Google geplaatst en geen concepten gemaakt." },
  { id: "jobs", label: "Achtergrondtaken", effect: "Geplande taken (cron) doen niets, ook geen synchronisatie." },
  { id: "integration:google", label: "Koppeling Google", effect: "Geen verkeer met Google-diensten (Gmail, Agenda, Bedrijfsprofiel, Ads, Analytics, Search Console)." },
  { id: "integration:meta", label: "Koppeling Meta", effect: "Geen verkeer met Instagram en Facebook; berichten van de webhook worden niet verwerkt." },
] as const;
export type Control = (typeof CONTROLS)[number]["id"];
export const isControl = (v: unknown): v is Control => CONTROLS.some((c) => c.id === v);
