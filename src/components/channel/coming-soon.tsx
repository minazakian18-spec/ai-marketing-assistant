import { Clock } from "lucide-react";

// Automation is not offered yet. The tab stays visible with a clear
// "Binnenkort" state; nothing here runs or saves anything.
const CONTENT = {
  social: {
    title: "Social media automatisering",
    text: "Binnenkort automatiseert Mavix terugkerende social media-taken, zodat jij meer tijd overhoudt voor je bedrijf.",
    items: ["Automatische contentplanning", "Slimme publicatiemomenten", "Terugkerende campagnes", "AI-gestuurde workflows"],
  },
  email: {
    title: "E-mailautomatisering",
    text: "Binnenkort helpt Mavix je automatisch de juiste e-mails op het juiste moment naar de juiste klanten te versturen.",
    items: ["Welkomstmails", "Klantopvolging", "Gepersonaliseerde campagnes", "Heractivatiecampagnes", "Automatische klantsegmentatie"],
  },
};

export function ComingSoon({ kind }: { kind: keyof typeof CONTENT }) {
  const c = CONTENT[kind];
  return (
    <section className="soon" aria-labelledby={"soon-" + kind}>
      <span className="soon-badge">
        <Clock size={14} aria-hidden="true" /> Binnenkort
      </span>
      <h2 id={"soon-" + kind}>{c.title}</h2>
      <p>{c.text}</p>
      <h3>Wat we van plan zijn</h3>
      <ul>
        {c.items.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
      <p className="soon-note">Deze functies zijn nog niet beschikbaar. Tot die tijd maak en plan je alles zelf via Maken.</p>
    </section>
  );
}
