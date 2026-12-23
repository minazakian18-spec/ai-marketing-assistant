"use client";
import Link from "next/link";
import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Check, Copy, ExternalLink, History, Loader2, RefreshCw } from "lucide-react";
import { TwoPane } from "@/components/mobile/two-pane";
import { useWorkspace } from "@/components/workspace-provider";
import { generateCampaignDraft } from "@/lib/api-client";
import { aiChannels, campaignItems, campaignSummary, withVersion, type CampaignChannel, type ContentVersion } from "@/lib/campaigns";
import { postKind } from "@/lib/studio-board";
import type { Post, Workspace } from "@/lib/types";
import type { EmailCampaign } from "@/lib/email-model";
import type { MarketingCopy } from "@/lib/studio";
import { CampaignBuilder, CAMPAIGN_PARTS } from "@/components/studio/campaign-builder";
import { EmailPreview, FacebookPreview, InstagramPreview } from "@/components/studio/previews";
import { PageLayout } from "@/components/page-layout";
import "../../../studio.css";

// Multi-channel campaigns in Content Studio: one goal -> coherent drafts for
// Instagram, e-mail and marketing copy, saved as drafts in the modules that
// own them (linked by campaignId). Approving happens here; scheduling and
// sending stay in Social / E-mail, where their checks already live.

const CHANNEL = CAMPAIGN_PARTS;
const STATUS_LABEL: Record<string, string> = {
  draft: "Concept",
  approved: "Goedgekeurd",
  scheduled: "Ingepland",
  published: "Gepubliceerd (gesimuleerd)",
  sent: "Verzonden (gesimuleerd)",
  ready: "Klaar",
  rejected: "Afgewezen",
  blocked: "Geblokkeerd",
  failed: "Mislukt",
};
const fmtDate = (d: string) => (d ? new Date(d).toLocaleString("nl-NL", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");

// ---------------------------------------------------------------- campaign view

type Item =
  | { kind: "instagram"; record: Post }
  | { kind: "email"; record: EmailCampaign }
  | { kind: "copy"; record: MarketingCopy };

/** Which campaign part an item is: Facebook posts are post records published to Facebook only. */
const partOf = (i: Item): CampaignChannel => {
  if (i.kind !== "instagram") return i.kind;
  const kind = postKind(i.record);
  if (kind === "story") return i.record.platforms?.length && !i.record.platforms.includes("instagram") ? "facebook_story" : "instagram_story";
  return kind === "facebook" ? "facebook" : "instagram";
};

function CampaignView({ id }: { id: string }) {
  const { data, save, ready } = useWorkspace();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [text, setText] = useState<Record<string, string>>({});
  const campaign = (data.campaigns || []).find((c) => c.id === id);
  const items = useMemo<Item[]>(() => {
    if (!campaign) return [];
    const r = campaignItems(data, campaign.id);
    return [...r.posts.map((record) => ({ kind: "instagram" as const, record })), ...r.emails.map((record) => ({ kind: "email" as const, record })), ...r.copies.map((record) => ({ kind: "copy" as const, record }))];
  }, [data, campaign]);
  if (!ready)
    return (
      <PageLayout title="Campagne" back={{ href: "/studio?tab=in-een", label: "Alles in één keer" }} className="st2 cp">
        <p role="status">Campagne laden…</p>
      </PageLayout>
    );
  if (!campaign)
    return (
      <PageLayout title="Campagne niet gevonden" back={{ href: "/studio?tab=in-een", label: "Alles in één keer" }} className="st2 cp">
        <p>Deze campagne bestaat niet (meer).</p>
      </PageLayout>
    );
  const sum = campaignSummary(data, campaign);

  // Applies a change to one item in the module that owns it, keeping its previous text.
  async function update(item: Item, change: Record<string, unknown>, message: string) {
    setBusy(item.record.id);
    setError("");
    const now = new Date().toISOString();
    let next: Workspace = data;
    if (item.kind === "instagram") {
      const prev = item.record;
      next = { ...data, posts: data.posts.map((p) => (p.id === prev.id ? withVersion(p, { caption: prev.caption, hashtags: prev.hashtags }, { ...change, updatedAt: now } as Partial<Post>) : p)) };
    } else if (item.kind === "email") {
      const prev = item.record;
      next = { ...data, email: { ...data.email!, campaigns: data.email!.campaigns.map((c) => (c.id === prev.id ? withVersion(c, { subject: prev.subject, preview: prev.preview, body: prev.body }, { ...change, updatedAt: now } as Partial<EmailCampaign>) : c)) } };
    } else {
      const prev = item.record;
      next = { ...data, copies: (data.copies || []).map((c) => (c.id === prev.id ? withVersion(c, { title: prev.title, body: prev.body }, { ...change, updatedAt: now } as Partial<MarketingCopy>) : c)) };
    }
    next = { ...next, campaigns: (next.campaigns || []).map((c) => (c.id === campaign!.id ? { ...c, updatedAt: now } : c)) };
    const ok = await save(next, message);
    setBusy("");
    if (!ok) setError("Opslaan is niet gelukt. De vorige versie is bewaard; probeer het opnieuw.");
    return ok;
  }
  async function regenerate(item: Item) {
    setBusy(item.record.id);
    setError("");
    try {
      const part = partOf(item);
      const { draft } = await generateCampaignDraft(campaign!.goal, aiChannels([part]), data.profile.name || "");
      const change =
        (part === "instagram_story" || part === "facebook_story") && draft.story
          ? { caption: draft.story.text, visualBrief: draft.story.visual_brief || undefined, status: "draft" }
          : part === "facebook" && draft.facebook
          ? { caption: draft.facebook.caption, status: "draft" }
          : item.kind === "instagram" && draft.instagram
          ? { caption: draft.instagram.caption, hashtags: draft.instagram.hashtags, status: "draft" }
          : item.kind === "email" && draft.email
            ? { subject: draft.email.subject, preview: draft.email.preview, body: draft.email.body, cta: draft.email.cta, status: "draft" }
            : item.kind === "copy" && draft.copy
              ? { title: draft.copy.title, body: draft.copy.body, status: "draft" }
              : null;
      if (!change) throw new Error("Er kwam geen nieuwe tekst terug.");
      await update(item, change, "Nieuwe versie opgeslagen; de vorige staat in de geschiedenis");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Opnieuw maken is niet gelukt.");
      setBusy("");
    }
  }
  async function duplicate(item: Item) {
    const now = new Date().toISOString();
    const copyId = crypto.randomUUID();
    let next: Workspace = data;
    if (item.kind === "instagram") next = { ...data, posts: [{ ...item.record, id: copyId, status: "draft", date: "", history: undefined, createdAt: now, updatedAt: now }, ...data.posts] };
    else if (item.kind === "email") next = { ...data, email: { ...data.email!, campaigns: [{ ...item.record, id: copyId, status: "draft", date: "", history: undefined, createdAt: now, updatedAt: now }, ...data.email!.campaigns] } };
    else next = { ...data, copies: [{ ...item.record, id: copyId, status: "draft", history: undefined, createdAt: now, updatedAt: now }, ...(data.copies || [])] };
    setBusy(item.record.id);
    const ok = await save(next, "Kopie opgeslagen als concept");
    setBusy("");
    if (!ok) setError("Dupliceren is niet gelukt.");
  }
  const mainText = (i: Item) => (i.kind === "instagram" ? i.record.caption : i.kind === "email" ? i.record.body : i.record.body);
  const restoreChange = (i: Item, v: ContentVersion) =>
    i.kind === "instagram" ? { caption: v.caption ?? i.record.caption, hashtags: v.hashtags ?? i.record.hashtags } : i.kind === "email" ? { subject: v.subject ?? i.record.subject, preview: v.preview ?? i.record.preview, body: v.body ?? i.record.body } : { title: v.title ?? i.record.title, body: v.body ?? i.record.body };
  const href = (i: Item) => (i.kind === "instagram" ? "/studio/maken?post=" + i.record.id : i.kind === "email" ? "/email?tab=assist&campaign=" + i.record.id : "/studio/tekst?id=" + i.record.id);

  return (
    <PageLayout title={campaign.title} subtitle={campaign.goal} back={{ href: "/studio?tab=in-een", label: "Alles in één keer" }} className="st2 cp">
      <p className="cp-summary">
        {sum.total} {sum.total === 1 ? "onderdeel" : "onderdelen"} · {sum.drafts} concept · {sum.approved} goedgekeurd · {sum.scheduled} ingepland
        {campaign.source === "agent" && " · gemaakt met Mafix Agent"}
      </p>
      {error && (
        <p className="cp-error" role="alert">
          {error}
        </p>
      )}
      {campaign.visualBrief && (
        <section className="st2-panel cp-brief-box">
          <h2 className="st2-section-title">Fotobriefing</h2>
          <p>{campaign.visualBrief}</p>
          <small className="cp-muted">Mafix maakt geen afbeeldingen. Kies of maak een foto die hierbij past en voeg hem toe bij het inplannen.</small>
        </section>
      )}
      <div className="cp-items">
        {items.map((i) => {
          const part = partOf(i);
          const Icon = CHANNEL[part].icon;
          const status = i.record.status as string;
          const editable = status === "draft" || status === "approved" || status === "ready";
          const versions = i.record.history || [];
          const isEditing = editing === i.record.id;
          return (
            <article key={i.record.id} className="st2-panel cp-item">
              <header className="cp-item-head">
                <span className={"st2-channel-icon is-" + CHANNEL[part].tone}>
                  <Icon size={16} aria-hidden="true" />
                </span>
                <div>
                  <h2>{CHANNEL[part].label}</h2>
                  <small>
                    <span className={"st2-status is-" + (status === "sent" ? "published" : status === "ready" ? "approved" : status)}>{STATUS_LABEL[status] || status}</span>
                    {"date" in i.record && i.record.date ? ` · ${status === "scheduled" ? "gepland" : "voorgesteld"}: ${fmtDate(i.record.date)}` : ""}
                  </small>
                </div>
                <Link href={href(i)} className="button secondary">
                  <ExternalLink size={14} /> {i.kind === "copy" ? "Openen" : "Openen en inplannen"}
                </Link>
              </header>
              {i.kind === "instagram" ? (
                <TwoPane first="Tekst">
                  {isEditing ? <textarea rows={8} value={text[i.record.id] ?? i.record.caption} onChange={(e) => setText({ ...text, [i.record.id]: e.target.value })} aria-label="Caption" /> : <p className="cp-text">{i.record.caption}</p>}
                  {part === "facebook" ? (
                    <FacebookPreview name={data.profile.name} text={text[i.record.id] ?? i.record.caption} brief={i.record.visualBrief} />
                  ) : (
                    <InstagramPreview name={data.profile.name} caption={text[i.record.id] ?? i.record.caption} hashtags={i.record.hashtags} brief={i.record.visualBrief} />
                  )}
                </TwoPane>
              ) : i.kind === "email" ? (
                <TwoPane first="Tekst">
                  {isEditing ? <textarea rows={8} value={text[i.record.id] ?? i.record.body} onChange={(e) => setText({ ...text, [i.record.id]: e.target.value })} aria-label="Inhoud" /> : <p className="cp-text">{i.record.body}</p>}
                  <EmailPreview sender={i.record.sender} subject={i.record.subject} preview={i.record.preview} body={text[i.record.id] ?? i.record.body} cta={i.record.cta} />
                </TwoPane>
              ) : isEditing ? (
                <textarea rows={6} value={text[i.record.id] ?? i.record.body} onChange={(e) => setText({ ...text, [i.record.id]: e.target.value })} aria-label="Tekst" />
              ) : (
                <p className="cp-text">
                  <strong>{i.record.title}</strong>
                  <br />
                  {i.record.body}
                </p>
              )}
              <div className="cp-item-actions">
                {isEditing ? (
                  <>
                    <button
                      type="button"
                      className="button primary"
                      disabled={busy === i.record.id}
                      onClick={() =>
                        void update(i, i.kind === "instagram" ? { caption: text[i.record.id] ?? mainText(i), status: "draft" } : { body: text[i.record.id] ?? mainText(i), status: "draft" }, "Wijziging opgeslagen").then((ok) => ok && setEditing(null))
                      }
                    >
                      <Check size={14} /> Opslaan
                    </button>
                    <button type="button" className="button secondary" onClick={() => (setEditing(null), setText({ ...text, [i.record.id]: mainText(i) }))}>
                      Annuleren
                    </button>
                  </>
                ) : (
                  <>
                    {editable && (
                      <button type="button" className="button secondary" onClick={() => (setEditing(i.record.id), setText({ ...text, [i.record.id]: mainText(i) }))}>
                        Bewerken
                      </button>
                    )}
                    {editable && (
                      <button type="button" className="button secondary" disabled={busy === i.record.id} onClick={() => void regenerate(i)}>
                        {busy === i.record.id ? <Loader2 size={14} className="seo-spin" /> : <RefreshCw size={14} />} Opnieuw maken
                      </button>
                    )}
                    {(status === "draft" || (i.kind === "copy" && status === "draft")) && (
                      <button type="button" className="button secondary" disabled={busy === i.record.id} onClick={() => void update(i, { status: i.kind === "copy" ? "ready" : "approved" }, "Goedgekeurd")}>
                        <Check size={14} /> Goedkeuren
                      </button>
                    )}
                    <button type="button" className="button secondary" disabled={busy === i.record.id} onClick={() => void duplicate(i)}>
                      <Copy size={14} /> Dupliceren
                    </button>
                  </>
                )}
              </div>
              {versions.length > 0 && (
                <details className="cp-history">
                  <summary>
                    <History size={14} aria-hidden="true" /> Eerdere versies ({versions.length})
                  </summary>
                  <ol>
                    {versions.map((v, n) => (
                      <li key={v.at + n}>
                        <time>{fmtDate(v.at)}</time>
                        <p>{(v.caption || v.body || v.subject || v.title || "").slice(0, 220)}</p>
                        {editable && (
                          <button type="button" className="seo-link-button" onClick={() => void update(i, { ...restoreChange(i, v), status: "draft" }, "Vorige versie teruggezet")}>
                            Terugzetten
                          </button>
                        )}
                      </li>
                    ))}
                  </ol>
                </details>
              )}
            </article>
          );
        })}
      </div>
      {!!campaign.ctas?.length && (
        <section className="st2-panel">
          <h2 className="st2-section-title">Ideeën voor je call-to-action</h2>
          <ul className="cp-chips">
            {campaign.ctas.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </section>
      )}
      <p className="st2-foot">
        Goedgekeurde en ingeplande onderdelen staan ook in de <Link href="/calendar">kalender</Link>. Inplannen doe je bij Social of E-mail, waar Mafix controleert of alles klaar is.
        Publiceren en versturen zijn in Mafix nog gesimuleerd.
      </p>
    </PageLayout>
  );
}

function CampaignPage() {
  const search = useSearchParams();
  const id = search.get("id");
  if (id) return <CampaignView id={id} />;
  return (
    <PageLayout title="Alles in één keer" subtitle="Eén onderwerp: Instagram- en Facebook-post en -story en een nieuwsbrief. Jij controleert alles." back={{ href: "/studio?tab=in-een", label: "Alles in één keer" }} className="st2">
      <CampaignBuilder initialGoal={search.get("doel")?.slice(0, 700) || ""} />
    </PageLayout>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<p role="status">Laden…</p>}>
      <CampaignPage />
    </Suspense>
  );
}

