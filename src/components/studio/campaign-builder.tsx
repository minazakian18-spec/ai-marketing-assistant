"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CalendarClock, Check, FileText, Loader2, RefreshCw, Sparkles } from "lucide-react";
import { FacebookLogo, InstagramLogo as Instagram, GmailLogo as Mail } from "@/components/brand-logos";
import { TwoPane } from "@/components/mobile/two-pane";
import { showOnPhone } from "@/components/mobile/use-mobile";
import { useWorkspace } from "@/components/workspace-provider";
import { generateCampaignDraft, type CampaignDraft } from "@/lib/api-client";
import { addCampaign, aiChannels, buildCampaignRecords, isStoryPart, partSchedule, suggestedDate, type CampaignChannel } from "@/lib/campaigns";
import type { Workspace } from "@/lib/types";
import { Count, EmailPreview, FacebookPreview, InstagramPreview, StoryPreview } from "./previews";

// Alles in één keer: the owner describes the subject or offer once, ticks the
// parts they want and gets Instagram post and story, Facebook post and story,
// a newsletter and (optionally) extra texts together to edit and plan. Saved as drafts in
// the modules that own them (linked by campaignId); nothing is published or
// sent from here.

export const CAMPAIGN_PARTS: Record<CampaignChannel, { label: string; help?: string; icon: typeof Instagram; tone: string }> = {
  instagram: { label: "Instagram-post", icon: Instagram, tone: "instagram" },
  instagram_story: { label: "Instagram-story", icon: Instagram, tone: "story" },
  facebook: { label: "Facebook-post", icon: FacebookLogo, tone: "facebook" },
  facebook_story: { label: "Facebook-story", icon: FacebookLogo, tone: "facebook" },
  email: { label: "Nieuwsbrief", icon: Mail, tone: "email" },
  copy: { label: "Extra tekst", help: "Website, advertentie of flyer (optioneel)", icon: FileText, tone: "copy" },
};
const ORDER: CampaignChannel[] = ["instagram", "instagram_story", "facebook", "facebook_story", "email", "copy"];
type Story = { text: string; visual_brief: string };
type Draft = Omit<CampaignDraft, "story" | "schedule"> & { instagram_story: Story | null; facebook_story: Story | null };

export function CampaignBuilder({ initialGoal = "" }: { initialGoal?: string }) {
  const { data, save } = useWorkspace();
  const router = useRouter();
  const [goal, setGoal] = useState(initialGoal);
  const [details, setDetails] = useState("");
  const [channels, setChannels] = useState<CampaignChannel[]>(["instagram", "instagram_story", "facebook", "facebook_story", "email"]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [dates, setDates] = useState<Partial<Record<CampaignChannel, string>>>({});
  const [example, setExample] = useState(false);
  const [busy, setBusy] = useState<"" | "all" | CampaignChannel | "save">("");
  const [error, setError] = useState("");
  const result = useRef<HTMLHeadingElement>(null);
  const name = data.profile.name || "";
  // The facts the owner gave travel with the subject, so Mafix never has to guess them.
  const brief = () => [goal.trim(), details.trim() && "Details die kloppen: " + details.trim()].filter(Boolean).join("\n").slice(0, 1000);

  async function generate(only?: CampaignChannel) {
    if (goal.trim().length < 5) return setError("Beschrijf je onderwerp of aanbieding in minstens een paar woorden.");
    setError("");
    setBusy(only || "all");
    try {
      const wanted = only ? [only] : ORDER.filter((c) => channels.includes(c));
      const r = await generateCampaignDraft(brief(), aiChannels(wanted), name);
      setExample(r.example);
      const fresh: Partial<Draft> = {};
      for (const c of wanted) {
        if (isStoryPart(c)) fresh[c] = r.draft.story ? { ...r.draft.story } : null;
        else (fresh as Record<string, unknown>)[c] = r.draft[c];
      }
      // Regenerating one part replaces only that part; the chosen moments stay.
      setDraft((d) =>
        only && d
          ? { ...d, ...fresh }
          : { title: r.draft.title, ctas: r.draft.ctas, missing_facts: r.draft.missing_facts, instagram: null, instagram_story: null, facebook: null, facebook_story: null, email: null, copy: null, ...fresh },
      );
      if (!only) window.requestAnimationFrame(() => showOnPhone(result.current));
      setDates((cur) => {
        const next = only ? { ...cur } : {};
        for (const s of partSchedule(r.draft.schedule, wanted)) next[s.channel] = only && cur[s.channel] ? cur[s.channel] : suggestedDate(new Date(), s.day_offset, s.time);
        return next;
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "De campagne kon niet worden gemaakt. Probeer het opnieuw.");
    } finally {
      setBusy("");
    }
  }
  async function keep() {
    if (!draft) return;
    setBusy("save");
    setError("");
    const records = buildCampaignRecords({ ...draft, goal: brief() }, { source: "studio", profile: data.profile, dates });
    const ok = await save(addCampaign(data, records) as Workspace, "Campagne opgeslagen als concepten");
    setBusy("");
    if (ok) router.push("/studio/campagne?id=" + records.campaign.id);
    else setError("Opslaan is niet gelukt. Er is niets bewaard; probeer het opnieuw.");
  }
  const set = <K extends CampaignChannel>(k: K, patch: Partial<NonNullable<Draft[K]>>) => setDraft((d) => (d && d[k] ? { ...d, [k]: { ...d[k]!, ...patch } } : d));
  const parts = draft ? ORDER.filter((c) => draft[c]) : [];

  return (
    <div className="cp cpb">
      <section className="st2-panel cp-brief" aria-labelledby="cpb-1">
        <h2 id="cpb-1" className="cpb-step">
          <span className="st2-step-n">1</span> Waar gaat je campagne over?
        </h2>
        <label className="cp-label" htmlFor="cp-goal">
          Onderwerp of aanbieding
        </label>
        <textarea id="cp-goal" rows={3} maxLength={700} value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="Bijv. Ons nieuwe weekendmenu, vanaf vrijdag te bestellen." />
        <label className="cp-label" htmlFor="cp-details">
          Details die kloppen <span className="cp-muted">(optioneel)</span>
        </label>
        <input id="cp-details" maxLength={280} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Bijv. prijs, datum, voorwaarden of een link" />
        <small className="cp-muted">Mafix gebruikt je Brand Hub en alleen de details die je hier geeft. Prijzen, kortingen en data worden nooit verzonnen.</small>

        <h2 id="cpb-2" className="cpb-step cpb-step-2">
          <span className="st2-step-n">2</span> Wat wil je maken?
        </h2>
        <div className="cpb-parts" role="group" aria-labelledby="cpb-2">
          {ORDER.map((c) => {
            const P = CAMPAIGN_PARTS[c];
            const on = channels.includes(c);
            return (
              <label key={c} className={"cpb-part" + (on ? " is-on" : "")}>
                <input type="checkbox" checked={on} onChange={(e) => setChannels((cs) => (e.target.checked ? [...cs, c] : cs.filter((x) => x !== c)))} />
                <span className={"st2-channel-icon is-" + P.tone}>
                  <P.icon size={16} aria-hidden="true" />
                </span>
                <span className="cpb-part-text">
                  <strong>
                    {P.label}
                  </strong>
                  {P.help && <small>{P.help}</small>}
                </span>
              </label>
            );
          })}
        </div>
        <div className="cp-actions">
          <button type="button" className="button primary" onClick={() => void generate()} disabled={!!busy || !channels.length}>
            {busy === "all" ? <Loader2 size={15} className="seo-spin" /> : <Sparkles size={15} />} {draft ? "Alles opnieuw maken" : "Alles in één keer maken"}
          </button>
          {!channels.length && <small className="cp-muted">Kies minstens één onderdeel.</small>}
        </div>
        {error && (
          <p className="cp-error" role="alert">
            {error}
          </p>
        )}
      </section>

      {draft && (
        <>
          <h2 className="cpb-step cpb-result-title" ref={result}>
            <span className="st2-step-n">3</span> Bekijk, bewerk en plan
          </h2>
          {example && <p className="cp-note">Testmodus: dit is een voorbeeld zonder AI, met plekken die je zelf invult.</p>}
          {draft.missing_facts.length > 0 && (
            <div className="cp-warn" role="status">
              <AlertTriangle size={16} aria-hidden="true" />
              <div>
                <strong>Vul dit zelf aan</strong>
                <ul>
                  {draft.missing_facts.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
          <div className="cp-items">
            {parts.map((c) => (
              <article key={c} className="st2-panel cp-item">
                <PartHead channel={c} busy={busy === c} disabled={!!busy} onRegenerate={() => void generate(c)} />
                {c === "instagram" && draft.instagram && (
                  <TwoPane>
                    <div className="cp-fields">
                      <label>
                        Caption <Count value={draft.instagram.caption} hard={2200} />
                        <textarea rows={8} value={draft.instagram.caption} onChange={(e) => set("instagram", { caption: e.target.value })} />
                      </label>
                      <label>
                        Hashtags <small className="cp-count">{draft.instagram.hashtags.split(/\s+/).filter((h) => h.startsWith("#")).length} hashtags (max. 30)</small>
                        <input value={draft.instagram.hashtags} onChange={(e) => set("instagram", { hashtags: e.target.value })} />
                      </label>
                      <label>
                        Fotobriefing <small className="cp-count">Mafix maakt hier geen afbeeldingen; dit beschrijft welke foto past.</small>
                        <textarea rows={2} value={draft.instagram.visual_brief} onChange={(e) => set("instagram", { visual_brief: e.target.value })} />
                      </label>
                    </div>
                    <InstagramPreview name={name} caption={draft.instagram.caption} hashtags={draft.instagram.hashtags} brief={draft.instagram.visual_brief} />
                  </TwoPane>
                )}
                {isStoryPart(c) && draft[c] && (
                  <TwoPane>
                    <div className="cp-fields">
                      <label>
                        Tekst op de foto <Count value={draft[c]!.text} soft={40} />
                        <input value={draft[c]!.text} maxLength={120} onChange={(e) => set(c, { text: e.target.value })} />
                      </label>
                      <label>
                        Fotobriefing <small className="cp-count">Een staande foto (9:16). Een story toont geen bijschrift.</small>
                        <textarea rows={3} value={draft[c]!.visual_brief} onChange={(e) => set(c, { visual_brief: e.target.value })} />
                      </label>
                    </div>
                    <StoryPreview name={name} platform={c === "instagram_story" ? "instagram" : "facebook"} text={draft[c]!.text} brief={draft[c]!.visual_brief} />
                  </TwoPane>
                )}
                {c === "facebook" && draft.facebook && (
                  <TwoPane>
                    <div className="cp-fields">
                      <label>
                        Tekst <Count value={draft.facebook.caption} />
                        <textarea rows={8} value={draft.facebook.caption} onChange={(e) => set("facebook", { caption: e.target.value })} />
                      </label>
                    </div>
                    <FacebookPreview name={name} text={draft.facebook.caption} brief={draft.instagram?.visual_brief} />
                  </TwoPane>
                )}
                {c === "email" && draft.email && (
                  <TwoPane>
                    <div className="cp-fields">
                      <label>
                        Onderwerp <Count value={draft.email.subject} soft={60} />
                        <input value={draft.email.subject} onChange={(e) => set("email", { subject: e.target.value })} />
                      </label>
                      <label>
                        Voorbeeldtekst <Count value={draft.email.preview} soft={90} />
                        <input value={draft.email.preview} onChange={(e) => set("email", { preview: e.target.value })} />
                      </label>
                      <label>
                        Inhoud
                        <textarea rows={8} value={draft.email.body} onChange={(e) => set("email", { body: e.target.value })} />
                      </label>
                      <label>
                        Knoptekst
                        <input value={draft.email.cta} maxLength={60} onChange={(e) => set("email", { cta: e.target.value })} />
                      </label>
                    </div>
                    <EmailPreview sender={name} subject={draft.email.subject} preview={draft.email.preview} body={draft.email.body} cta={draft.email.cta} />
                  </TwoPane>
                )}
                {c === "copy" && draft.copy && (
                  <div className="cp-fields">
                    <label>
                      Titel
                      <input value={draft.copy.title} onChange={(e) => set("copy", { title: e.target.value })} />
                    </label>
                    <label>
                      Tekst <Count value={draft.copy.body} />
                      <textarea rows={6} value={draft.copy.body} onChange={(e) => set("copy", { body: e.target.value })} />
                    </label>
                  </div>
                )}
                {c !== "copy" && (
                  <label className="cpb-when">
                    <CalendarClock size={15} aria-hidden="true" />
                    <span>Moment</span>
                    <input type="datetime-local" value={dates[c] || ""} onChange={(e) => setDates((d) => ({ ...d, [c]: e.target.value }))} />
                    <small className="cp-muted">{dates[c] ? "Voorstel; je plant definitief in na goedkeuring." : "Nog geen moment gekozen."}</small>
                  </label>
                )}
              </article>
            ))}
          </div>
          {draft.ctas.length > 0 && (
            <section className="st2-panel">
              <h2 className="st2-section-title">Ideeën voor je call-to-action</h2>
              <ul className="cp-chips">
                {draft.ctas.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </section>
          )}
          <div className="cp-save">
            <button type="button" className="button primary" onClick={() => void keep()} disabled={!!busy}>
              {busy === "save" ? <Loader2 size={15} className="seo-spin" /> : <Check size={15} />} Opslaan en naar de campagne
            </button>
            <small className="cp-muted">Alles wordt bewaard als concept met het gekozen moment en staat ook in Alle content en in de kalender. Er wordt niets gepubliceerd of verstuurd.</small>
          </div>
        </>
      )}
    </div>
  );
}

function PartHead({ channel, busy, disabled, onRegenerate }: { channel: CampaignChannel; busy: boolean; disabled: boolean; onRegenerate: () => void }) {
  const P = CAMPAIGN_PARTS[channel];
  return (
    <header className="cp-item-head">
      <span className={"st2-channel-icon is-" + P.tone}>
        <P.icon size={16} aria-hidden="true" />
      </span>
      <div>
        <h2>{P.label}</h2>
        {P.help && <small>{P.help}</small>}
      </div>
      <button type="button" className="button secondary" onClick={onRegenerate} disabled={disabled}>
        {busy ? <Loader2 size={14} className="seo-spin" /> : <RefreshCw size={14} />} Opnieuw maken
      </button>
    </header>
  );
}
