"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Lightbulb, Loader2, Megaphone, Pencil, Plus, Sparkles, Trash2, Wand2 } from "lucide-react";
import { useWorkspace } from "@/components/workspace-provider";
import { ConfirmDialog } from "@/components/account/confirm-dialog";
import { generateContentIdeas } from "@/lib/api-client";
import { CREATE_OPTIONS, brandGaps } from "@/lib/studio";
import { IDEA_LIMIT, ideaMoments, type Idea, type IdeaChannel } from "@/lib/studio-board";
import { KIND_ICON } from "./all-content";

// Content Studio → Ideeën: the customer's own ideas and ideas Mavix suggests
// from the Brand Hub, the season and upcoming holidays. From an idea one
// click opens the content editor (or the campaign builder) with the idea
// filled in; nothing is published from here.

type Filter = "open" | "own" | "mavix" | "used";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "open", label: "Open" },
  { id: "own", label: "Eigen ideeën" },
  { id: "mavix", label: "Van Mavix" },
  { id: "used", label: "Gebruikt" },
];
const channelLabel = (c?: IdeaChannel) => CREATE_OPTIONS.find((o) => o.id === c)?.label;
const fmtDay = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("nl-NL", { day: "numeric", month: "short" });

export function IdeasBoard() {
  const { data, save } = useWorkspace();
  const router = useRouter();
  const ideas = useMemo(() => data.ideas || [], [data.ideas]);
  const [filter, setFilter] = useState<Filter>("open");
  const [form, setForm] = useState<{ id?: string; title: string; note: string; channel: IdeaChannel | "" } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [remove, setRemove] = useState<Idea | null>(null);
  const moments = useMemo(() => ideaMoments(new Date()), []);
  const gaps = brandGaps(data.profile);
  const shown = ideas.filter((i) => (filter === "used" ? !!i.usedAt : filter === "open" ? !i.usedAt : !i.usedAt && i.source === filter));
  const count = (f: Filter) => ideas.filter((i) => (f === "used" ? !!i.usedAt : f === "open" ? !i.usedAt : !i.usedAt && i.source === f)).length;

  async function addSuggestions() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const r = await generateContentIdeas(
        ideas.map((i) => i.title),
        data.profile,
      );
      const now = new Date().toISOString();
      const known = new Set(ideas.map((i) => i.title.toLowerCase()));
      const fresh: Idea[] = r.ideas
        .filter((i) => !known.has(i.title.toLowerCase()))
        .map((i) => ({ id: crypto.randomUUID(), title: i.title.slice(0, 160), note: i.note.slice(0, 1000) || undefined, occasion: i.occasion.slice(0, 60) || undefined, channel: i.channel, source: "mavix", createdAt: now, updatedAt: now }));
      if (!fresh.length) {
        setMessage("Mavix vond geen nieuwe ideeën die nog niet op je bord staan.");
        return;
      }
      const next = [...fresh, ...ideas].slice(0, IDEA_LIMIT);
      const ok = await save({ ...data, ideas: next }, fresh.length + (fresh.length === 1 ? " nieuw idee toegevoegd" : " nieuwe ideeën toegevoegd"));
      if (ok) {
        setFilter(filter === "own" || filter === "used" ? "open" : filter);
        setMessage(r.example ? "Testmodus: deze ideeën zijn gemaakt met vaste regels (seizoen en feestdagen), zonder AI. Met een echt account gebruikt Mavix AI en je Brand Hub." : "");
      } else setError("Opslaan is niet gelukt. Probeer het opnieuw.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Er konden geen ideeën worden gemaakt. Probeer het opnieuw.");
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (!form || !form.title.trim()) return;
    const now = new Date().toISOString();
    const base = { title: form.title.trim().slice(0, 160), note: form.note.trim().slice(0, 1000) || undefined, channel: form.channel || undefined };
    const next = form.id ? ideas.map((i) => (i.id === form.id ? { ...i, ...base, updatedAt: now } : i)) : [{ id: crypto.randomUUID(), ...base, source: "own" as const, createdAt: now, updatedAt: now }, ...ideas];
    if (next.length > IDEA_LIMIT) return setError(`Je bord heeft ruimte voor ${IDEA_LIMIT} ideeën. Verwijder eerst een paar gebruikte ideeën.`);
    const ok = await save({ ...data, ideas: next }, form.id ? "Idee bijgewerkt" : "Idee bewaard");
    if (ok) setForm(null);
  }

  // One click: mark the idea as used and open the editor with the idea filled in.
  async function use(idea: Idea, to: "content" | "campaign") {
    const brief = [idea.title, idea.note].filter(Boolean).join(". ").slice(0, 1000);
    const now = new Date().toISOString();
    await save({ ...data, ideas: ideas.map((i) => (i.id === idea.id ? { ...i, usedAt: i.usedAt || now, updatedAt: now } : i)) });
    if (to === "campaign") router.push("/studio/campagne?doel=" + encodeURIComponent(brief));
    else router.push("/studio/nieuw?" + new URLSearchParams({ kanaal: idea.channel || "instagram", brief }));
  }

  return (
    <div className="sx-ideas">
      <section className="st2-panel sx-generate" aria-labelledby="sx-gen">
        <div className="sx-generate-text">
          <h2 id="sx-gen">
            <Sparkles size={16} aria-hidden="true" /> Nieuwe ideeën met Mavix
          </h2>
          <p>
            Mavix kijkt naar je Brand Hub, het seizoen ({moments.season.toLowerCase()}) en de komende feestdagen.
            {gaps.length > 0 && (
              <>
                {" "}
                Met een complete <Link href="/brand-hub">Brand Hub</Link> worden de ideeën persoonlijker.
              </>
            )}
          </p>
          {moments.occasions.length > 0 && (
            <ul className="sx-moments" aria-label="Komende momenten">
              {moments.occasions.map((o) => (
                <li key={o.name + o.date}>
                  <CalendarDays size={13} aria-hidden="true" /> {o.name} <span>{fmtDay(o.date)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="sx-generate-actions">
          <button type="button" className="button primary" onClick={() => void addSuggestions()} disabled={busy}>
            {busy ? <Loader2 size={15} className="seo-spin" /> : <Wand2 size={15} />} Ideeën genereren
          </button>
          <button type="button" className="button secondary" onClick={() => setForm({ title: "", note: "", channel: "" })} disabled={!!form && !form.id}>
            <Plus size={15} /> Eigen idee
          </button>
        </div>
      </section>

      {message && (
        <p className="cp-note" role="status">
          {message}
        </p>
      )}
      {error && (
        <p className="cp-error" role="alert">
          {error}
        </p>
      )}

      {form && (
        <form
          className="st2-panel sx-form"
          aria-label={form.id ? "Idee bewerken" : "Nieuw idee"}
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <label>
            Idee
            <input value={form.title} maxLength={160} autoFocus required placeholder="Bijv. Laat zien hoe we de taarten voor het weekend maken" onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </label>
          <label>
            Toelichting <span className="cp-muted">(optioneel)</span>
            <textarea rows={2} value={form.note} maxLength={1000} placeholder="Wat wil je laten zien of vertellen?" onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </label>
          <label>
            Wordt het
            <select value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value as IdeaChannel | "" })}>
              <option value="">Nog niet bepaald</option>
              {CREATE_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <div className="sx-form-actions">
            <button type="button" className="button secondary" onClick={() => setForm(null)}>
              Annuleren
            </button>
            <button type="submit" className="button primary" disabled={!form.title.trim()}>
              {form.id ? "Opslaan" : "Idee bewaren"}
            </button>
          </div>
        </form>
      )}

      <div className="st2-filters sx-filters" role="tablist" aria-label="Filter ideeën">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" role="tab" aria-selected={filter === f.id} onClick={() => setFilter(f.id)}>
            {f.label} <span className="st2-count">{count(f.id)}</span>
          </button>
        ))}
      </div>

      {!shown.length ? (
        <div className="st2-panel st2-empty">
          <Lightbulb size={22} aria-hidden="true" />
          <p>{!ideas.length ? "Je ideeënbord is nog leeg. Bewaar je eigen ideeën of laat Mavix ideeën voorstellen." : filter === "used" ? "Je hebt nog geen idee gebruikt." : "Geen ideeën in deze lijst."}</p>
        </div>
      ) : (
        <ul className="sx-board">
          {shown.map((i) => {
            const Icon = i.channel ? KIND_ICON[i.channel] : Lightbulb;
            return (
              <li key={i.id} className={"sx-idea" + (i.usedAt ? " is-used" : "")}>
                <div className="sx-idea-top">
                  <span className={"sx-badge is-" + i.source}>{i.source === "mavix" ? "Mavix" : "Eigen idee"}</span>
                  {i.occasion && <span className="sx-badge">{i.occasion}</span>}
                  {i.usedAt && <span className="sx-badge is-used">Gebruikt</span>}
                  <span className="sx-idea-tools">
                    <button type="button" className="ui-icon-button" aria-label={"Bewerk " + i.title} onClick={() => setForm({ id: i.id, title: i.title, note: i.note || "", channel: i.channel || "" })}>
                      <Pencil size={14} />
                    </button>
                    <button type="button" className="ui-icon-button" aria-label={"Verwijder " + i.title} onClick={() => setRemove(i)}>
                      <Trash2 size={14} />
                    </button>
                  </span>
                </div>
                <h3>{i.title}</h3>
                {i.note && <p>{i.note}</p>}
                {i.channel && (
                  <span className="sx-idea-channel">
                    <Icon size={14} aria-hidden="true" /> {channelLabel(i.channel)}
                  </span>
                )}
                <div className="sx-idea-actions">
                  <button type="button" className="button primary" onClick={() => void use(i, "content")}>
                    <Sparkles size={14} /> Content maken
                  </button>
                  <button type="button" className="button secondary" onClick={() => void use(i, "campaign")} title="Maak er een campagne van">
                    <Megaphone size={14} /> Campagne
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={!!remove}
        onClose={() => setRemove(null)}
        title="Idee verwijderen?"
        confirmLabel="Verwijderen"
        danger
        onConfirm={async () => {
          const r = remove;
          setRemove(null);
          if (r) await save({ ...data, ideas: ideas.filter((i) => i.id !== r.id) }, "Idee verwijderd");
        }}
      >
        Het idee verdwijnt van je bord. Content die je er al mee maakte blijft bewaard.
      </ConfirmDialog>
    </div>
  );
}
