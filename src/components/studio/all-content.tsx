"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, FileText, Megaphone, Search, Smartphone, Trash2 } from "lucide-react";
import { FacebookLogo, InstagramLogo as Instagram, GmailLogo as Mail } from "@/components/brand-logos";
import { useWorkspace } from "@/components/workspace-provider";
import { ConfirmDialog } from "@/components/account/confirm-dialog";
import { DraftMenu } from "@/components/studio/draft-menu";
import { brandGaps, CREATE_OPTIONS, duplicateDraft, isDraft, removeDrafts, renameDraft, studioCounts, studioItems, type CreateOption, type DraftKey } from "@/lib/studio";
import { CONTENT_KINDS, CONTENT_STATUSES, DATE_RANGES, inRange, type ContentKind, type ContentStatus, type DateRange } from "@/lib/studio-board";

// Content Studio → Alle content: everything made in Mavix in one list
// (Instagram posts and stories, Facebook posts, e-mails, extra texts), read
// from the records the calendar, Social and E-mail use. Filter on type,
// status and date; drafts can be renamed, copied and removed here.

export const KIND_ICON: Record<ContentKind | CreateOption, typeof Instagram> = { instagram: Instagram, story: Smartphone, facebook: FacebookLogo, email: Mail, copy: FileText };
const KIND_LABEL = Object.fromEntries(CONTENT_KINDS.map((k) => [k.id, k.label])) as Record<ContentKind, string>;
const PAGE = 20;

function when(iso: string) {
  if (!iso) return "";
  const d = new Date(iso);
  const days = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  if (days < 1) return "vandaag " + d.toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" });
  if (days < 2) return "gisteren";
  return d.toLocaleDateString("nl-NL", { day: "numeric", month: "short" });
}
const planned = (iso: string) => new Date(iso).toLocaleString("nl-NL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function AllContent() {
  const { data, save } = useWorkspace();
  // ?status=review opens the list filtered (the dashboard links here when several concepts wait).
  const wanted = useSearchParams().get("status");
  const [kind, setKind] = useState<"all" | ContentKind>("all");
  const [status, setStatus] = useState<"all" | ContentStatus>(CONTENT_STATUSES.some((s) => s.id === wanted) ? (wanted as ContentStatus) : "all");
  const [range, setRange] = useState<DateRange>("all");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [selected, setSelected] = useState<DraftKey[]>([]);
  const [remove, setRemove] = useState<DraftKey[] | null>(null);
  const [rename, setRename] = useState<{ key: DraftKey; name: string } | null>(null);
  const items = useMemo(() => studioItems(data), [data]);
  const counts = studioCounts(items);
  const gaps = brandGaps(data.profile);
  const q = query.trim().toLowerCase();
  const filtered = items.filter((i) => (kind === "all" || i.kind === kind) && (status === "all" || i.status === status) && inRange(i, range) && (!q || i.title.toLowerCase().includes(q) || i.preview.toLowerCase().includes(q)));
  const shown = filtered.slice(0, limit);
  const filtering = kind !== "all" || status !== "all" || range !== "all" || !!q;
  const campaignTitle = (id?: string) => (id ? (data.campaigns || []).find((c) => c.id === id)?.title : undefined);
  const reset = () => (setKind("all"), setStatus("all"), setRange("all"), setQuery(""), setLimit(PAGE));

  return (
    <>
      <section aria-labelledby="sx-create">
        <h2 id="sx-create" className="st2-section-title">
          Snel maken
        </h2>
        <ul className="st2-channels sx-create">
          {CREATE_OPTIONS.map((c) => {
            const Icon = KIND_ICON[c.id];
            return (
              <li key={c.id}>
                <Link href={"/studio/nieuw?kanaal=" + c.id} className="st2-channel">
                  <span className={"st2-channel-icon is-" + c.id}>
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <strong>{c.label}</strong>
                  <span>{c.description}</span>
                  <ArrowRight size={15} className="st2-channel-go" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
          <li>
            <Link href="/studio?tab=campagne" className="st2-channel">
              <span className="st2-channel-icon is-campaign">
                <Megaphone size={18} aria-hidden="true" />
              </span>
              <strong>Campagne</strong>
              <span>Alles in één keer: Instagram, Facebook, e-mail en extra teksten.</span>
              <ArrowRight size={15} className="st2-channel-go" aria-hidden="true" />
            </Link>
          </li>
        </ul>
      </section>

      {gaps.length > 0 && (
        <p className="sx-hint">
          Mavix schrijft beter met een complete Brand Hub. Nog niet ingevuld: {gaps.map((g) => g.label.toLowerCase()).join(", ")}. <Link href="/brand-hub">Brand Hub openen</Link>
        </p>
      )}

      <section className="st2-panel sx-list" aria-labelledby="sx-all">
        <div className="st2-panel-head">
          <h2 id="sx-all">
            Alle content <span className="sx-total">{items.length}</span>
          </h2>
        </div>
        <div className="sx-toolbar" role="search">
          <label className="sx-search">
            <Search size={15} aria-hidden="true" />
            <span className="sr-only">Zoek in je content</span>
            <input type="search" value={query} placeholder="Zoek op titel of tekst" onChange={(e) => (setQuery(e.target.value), setLimit(PAGE))} />
          </label>
          <select aria-label="Type" value={kind} onChange={(e) => (setKind(e.target.value as typeof kind), setLimit(PAGE))}>
            <option value="all">Alle typen</option>
            {CONTENT_KINDS.map((k) => (
              <option key={k.id} value={k.id}>
                {k.label}
              </option>
            ))}
          </select>
          <select aria-label="Status" value={status} onChange={(e) => (setStatus(e.target.value as typeof status), setLimit(PAGE))}>
            <option value="all">Alle statussen</option>
            {CONTENT_STATUSES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label} ({counts[s.id as keyof typeof counts] ?? 0})
              </option>
            ))}
          </select>
          <select aria-label="Datum" value={range} onChange={(e) => (setRange(e.target.value as DateRange), setLimit(PAGE))}>
            {DATE_RANGES.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
          {filtering && (
            <button type="button" className="st2-link" onClick={reset}>
              Filters wissen
            </button>
          )}
        </div>

        {selected.length > 0 && (
          <div className="st2-bulk" role="region" aria-label="Selectie">
            <span>
              {selected.length} {selected.length === 1 ? "concept" : "concepten"} geselecteerd
            </span>
            <button type="button" className="st2-link" onClick={() => setSelected([])}>
              Selectie wissen
            </button>
            <button type="button" className="button secondary is-danger" onClick={() => setRemove(selected)}>
              <Trash2 size={15} aria-hidden="true" /> Verwijderen
            </button>
          </div>
        )}

        {!items.length ? (
          <div className="st2-empty">
            <FileText size={22} aria-hidden="true" />
            <p>Je hebt nog geen content gemaakt. Begin met een idee, een campagne of kies hierboven wat je wilt maken.</p>
            <Link href="/studio?tab=ideeen" className="button secondary">
              Naar je ideeën
            </Link>
          </div>
        ) : !filtered.length ? (
          <div className="st2-empty">
            <p>Geen content met deze filters.</p>
            <button type="button" className="button secondary" onClick={reset}>
              Filters wissen
            </button>
          </div>
        ) : (
          <ul className="st2-items">
            {shown.map((i) => {
              const Icon = KIND_ICON[i.kind];
              const k: DraftKey = { channel: i.channel, id: i.id };
              const draft = isDraft(data, k);
              const on = selected.some((s) => s.channel === k.channel && s.id === k.id);
              const camp = campaignTitle(i.campaignId);
              return (
                <li key={i.channel + i.id} className="st2-row">
                  {draft ? (
                    <input
                      type="checkbox"
                      className="st2-check"
                      aria-label={"Selecteer " + i.title}
                      checked={on}
                      onChange={() => setSelected((cur) => (on ? cur.filter((s) => !(s.channel === k.channel && s.id === k.id)) : [...cur, k]))}
                    />
                  ) : (
                    <span className="st2-check" aria-hidden="true" />
                  )}
                  <Link href={i.href} className="st2-item">
                    <span className={"st2-thumb is-" + i.kind} title={camp ? "Campagne: " + camp : undefined}>
                      {i.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={i.image} alt="" />
                      ) : (
                        <Icon size={16} aria-hidden="true" />
                      )}
                    </span>
                    <span className="st2-item-main">
                      <strong>{i.title}</strong>
                      <span>{i.preview || "Nog geen tekst"}</span>
                    </span>
                    <span className="st2-item-meta">
                      <span className={"st2-status is-" + i.status}>{i.statusLabel}</span>
                      <small>
                        {KIND_LABEL[i.kind]}
                        {camp ? " · uit campagne" : ""} · {i.date && (i.status === "scheduled" || i.status === "published") ? planned(i.date) : i.date ? "voorgesteld " + planned(i.date) : "bewerkt " + when(i.updatedAt)}
                      </small>
                    </span>
                  </Link>
                  <DraftMenu
                    href={i.href}
                    title={i.title}
                    canDelete={draft}
                    onRename={() => setRename({ key: k, name: i.title })}
                    onDuplicate={() => void save(duplicateDraft(data, k, crypto.randomUUID(), new Date().toISOString()), "Kopie gemaakt als concept.")}
                    onDelete={() => setRemove([k])}
                  />
                </li>
              );
            })}
          </ul>
        )}
        {filtered.length > shown.length && (
          <div className="sx-more">
            <span>
              {shown.length} van {filtered.length}
            </span>
            <button type="button" className="button secondary" onClick={() => setLimit((l) => l + PAGE)}>
              Meer tonen
            </button>
          </div>
        )}
        {items.length > 0 && (
          <p className="st2-foot">
            Ingeplande content zie je ook in de <Link href="/calendar">kalender</Link>. &quot;Wacht op goedkeuring&quot; zijn concepten die Mavix voor je klaarzette; jij keurt ze goed of past ze aan.
          </p>
        )}
      </section>

      <ConfirmDialog
        open={!!remove?.length}
        onClose={() => setRemove(null)}
        title={remove && remove.length > 1 ? remove.length + " concepten verwijderen?" : "Concept verwijderen?"}
        confirmLabel="Verwijderen"
        danger
        onConfirm={async () => {
          if (!remove) return;
          const keys = remove;
          setRemove(null);
          const ok = await save(removeDrafts(data, keys), keys.length > 1 ? keys.length + " concepten verwijderd." : "Concept verwijderd.");
          if (ok) setSelected((cur) => cur.filter((s) => !keys.some((k) => k.channel === s.channel && k.id === s.id)));
        }}
      >
        {remove && remove.length > 1 ? "Weet je zeker dat je deze concepten wilt verwijderen? Dit kan niet ongedaan worden gemaakt." : "Weet je zeker dat je dit concept wilt verwijderen? Dit kan niet ongedaan worden gemaakt."} Foto&apos;s in je Bibliotheek blijven bewaard.
      </ConfirmDialog>
      <dialog className="st2-rename" open={!!rename} aria-labelledby="st2-rename-title">
        {rename && (
          <form
            method="dialog"
            onSubmit={async (e) => {
              e.preventDefault();
              const r = rename;
              setRename(null);
              await save(renameDraft(data, r.key, r.name, new Date().toISOString()), "Naam gewijzigd.");
            }}
          >
            <h3 id="st2-rename-title">Naam wijzigen</h3>
            <input value={rename.name} maxLength={120} autoFocus aria-label="Nieuwe naam" onChange={(e) => setRename({ ...rename, name: e.target.value })} />
            <div className="st2-rename-actions">
              <button type="button" className="button secondary" onClick={() => setRename(null)}>
                Annuleren
              </button>
              <button type="submit" className="button primary" disabled={!rename.name.trim()}>
                Opslaan
              </button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}
