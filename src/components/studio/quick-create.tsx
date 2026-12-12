"use client";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, FileText, PenLine, Wand2 } from "lucide-react";
import { FacebookLogo, InstagramLogo, GmailLogo } from "@/components/brand-logos";
import { COPY_KINDS, type CopyKind } from "@/lib/studio";
import { QUICK_PLATFORMS, quickCreateHref, quickPreset, type QuickPlatform } from "@/lib/quick-create";

// Snel maken: platform first, then the type, then the idea. The real editor
// of that channel takes over (Content Studio editor for Instagram/Facebook,
// the e-mail editor for a newsletter, the text editor for other texts).

const ICON: Record<QuickPlatform, typeof InstagramLogo> = { instagram: InstagramLogo, facebook: FacebookLogo, email: GmailLogo, copy: FileText };
const PLACEHOLDER: Record<QuickPlatform, string> = {
  instagram: "Bijvoorbeeld: onze nieuwe pizza van de maand, voor gezinnen in het weekend",
  facebook: "Bijvoorbeeld: we zoeken een nieuwe collega voor de bediening",
  email: "Bijvoorbeeld: nieuwsbrief over de zomerkaart en onze terrasavonden",
  copy: "Bijvoorbeeld: een korte over-ons-tekst voor de website",
};

export function QuickCreate() {
  const router = useRouter();
  const search = useSearchParams();
  const preset = quickPreset(search.get("kanaal"));
  const [platform, setPlatform] = useState<QuickPlatform | null>(preset?.platform ?? null);
  const [type, setType] = useState<string>(preset?.type ?? "");
  // An idea from the ideas board arrives as ?brief=…; the owner can still change it.
  const [brief, setBrief] = useState(() => (search.get("brief") || "").slice(0, 1200));
  const [more, setMore] = useState(false);
  const [goal, setGoal] = useState("");
  const [cta, setCta] = useState("");
  const [language, setLanguage] = useState("nl");
  const [kind, setKind] = useState<CopyKind>("website");
  const P = QUICK_PLATFORMS.find((p) => p.id === platform);

  function pick(id: QuickPlatform) {
    setPlatform(id);
    setType(QUICK_PLATFORMS.find((p) => p.id === id)!.types[0].id);
  }
  function go(start: "ai" | "manual") {
    if (!platform || !type) return;
    const extra = [goal && "Doel: " + goal, cta && "Call-to-action: " + cta, language === "en" && "Schrijf in het Engels."].filter(Boolean).join(". ");
    router.push(quickCreateHref(platform, type, { brief: [brief.trim(), extra].filter(Boolean).join(". ").slice(0, 1500), start, kind }));
  }

  return (
    <div className="qc">
      <section className="st2-step" aria-labelledby="qc-1">
        <h2 id="qc-1">
          <span className="st2-step-n">1</span> Kies een kanaal
        </h2>
        <div className="qc-platforms" role="radiogroup" aria-label="Kanaal">
          {QUICK_PLATFORMS.filter((p) => p.id !== "copy").map((p) => {
            const Icon = ICON[p.id];
            return (
              <button key={p.id} type="button" role="radio" aria-checked={platform === p.id} className={"qc-platform" + (platform === p.id ? " is-on" : "")} onClick={() => pick(p.id)}>
                <span className={"st2-channel-icon is-" + p.id}>
                  <Icon size={18} aria-hidden="true" />
                </span>
                <strong>{p.label}</strong>
              </button>
            );
          })}
        </div>
        <button type="button" className={"qc-other" + (platform === "copy" ? " is-on" : "")} aria-pressed={platform === "copy"} onClick={() => pick("copy")}>
          <FileText size={14} aria-hidden="true" /> Andere tekst: website, advertentie of flyer
        </button>
      </section>

      {P && (
        <section className="st2-step" aria-labelledby="qc-2">
          <h2 id="qc-2">
            <span className="st2-step-n">2</span> Wat maak je?
          </h2>
          {platform === "copy" ? (
            <label className="st2-field qc-kind">
              <span className="sr-only">Soort tekst</span>
              <select value={kind} onChange={(e) => setKind(e.target.value as CopyKind)}>
                {COPY_KINDS.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.label} — {k.hint}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <div className="qc-types" role="radiogroup" aria-label={"Soort " + P.label}>
              {P.types.map((t) => (
                <button key={t.id} type="button" role="radio" aria-checked={type === t.id} className={"qc-type" + (type === t.id ? " is-on" : "")} onClick={() => setType(t.id)}>
                  <strong>{t.label}</strong>
                  <span>{t.hint}</span>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {P && type && (
        <section className="st2-step" aria-labelledby="qc-3">
          <h2 id="qc-3">
            <span className="st2-step-n">3</span> Wat wil je vertellen?
          </h2>
          <form
            className="st2-brief"
            onSubmit={(e) => {
              e.preventDefault();
              if (brief.trim()) go("ai");
            }}
          >
            <label className="sr-only" htmlFor="qc-brief">
              Beschrijf je idee
            </label>
            <textarea
              id="qc-brief"
              rows={3}
              maxLength={1200}
              value={brief}
              onChange={(e) => setBrief(e.target.value)}
              placeholder={PLACEHOLDER[P.id]}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && brief.trim()) {
                  e.preventDefault();
                  go("ai");
                }
              }}
            />
            <button type="button" className="st2-more" aria-expanded={more} onClick={() => setMore(!more)}>
              <ChevronDown size={14} aria-hidden="true" /> Meer opties
            </button>
            {more && (
              <div className="st2-more-fields">
                <label className="st2-field">
                  <span>Doel</span>
                  <input value={goal} maxLength={120} onChange={(e) => setGoal(e.target.value)} placeholder="Bijv. meer reserveringen doordeweeks" />
                </label>
                <label className="st2-field">
                  <span>Call-to-action</span>
                  <input value={cta} maxLength={120} onChange={(e) => setCta(e.target.value)} placeholder="Bijv. Reserveer via de link in bio" />
                </label>
                <label className="st2-field">
                  <span>Taal</span>
                  <select value={language} onChange={(e) => setLanguage(e.target.value)}>
                    <option value="nl">Nederlands</option>
                    <option value="en">Engels</option>
                  </select>
                </label>
              </div>
            )}
            <div className="st2-brief-actions">
              <button type="button" className="button secondary" onClick={() => go("manual")}>
                <PenLine size={15} /> Zelf schrijven
              </button>
              <button type="submit" className="button primary" disabled={!brief.trim()}>
                <Wand2 size={15} /> Maak met Mavix
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
