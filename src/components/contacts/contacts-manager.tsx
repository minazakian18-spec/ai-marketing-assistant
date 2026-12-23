"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Download, FileSpreadsheet, FolderInput, Mail, MoreHorizontal, Pencil, Plus, Search, ShieldCheck, Sparkles, Tag, Trash2, Users, X } from "lucide-react";
import { Menu } from "@/components/menu";
import { FilterBar } from "@/components/mobile/filter-bar";
import { useWorkspace } from "@/components/workspace-provider";
import { ConfirmDialog } from "@/components/account/confirm-dialog";
import { ContactFormDialog } from "./contact-form-dialog";
import { ImportWizard, type ImportSummary } from "./import-wizard";
import { ConsentDialog } from "./consent-dialog";
import { AnalysisDialog } from "./analysis-dialog";
import { SourcesPanel } from "./sources-panel";
import { CtDialog } from "./ct-dialog";
import { normalizeOrigin, originOf, OTHER_SOURCE, sourceFolders, sourceLabel } from "@/lib/contact-sources";
import { NEWSLETTER_GROUP } from "@/lib/newsletter";
import { audienceForFilter, contactName, distinctGroups } from "@/lib/contact-data";
import { CONSENT_LABEL, consentOf, type Consent } from "@/lib/contact-segments";
import { addTag, cleanTag, contactsCsv, distinctTags, lastActivity, sortContacts, type SortKey } from "@/lib/contact-analysis";
import { parseContactFile, type ParsedSheet } from "@/lib/contact-import";
import { isBrowserDemo } from "@/lib/demo";
import type { Contact } from "@/lib/types";

// Contacten: one table for every contact (search, filters, sorting, bulk
// actions, pages), manual entry, Excel/CSV import with mapping and merge, an
// analysis (segments, tags, duplicates) and linked sources that sync on their
// own. Consent (AVG): a contact only receives marketing e-mail with provable
// opt-in; see contact-segments.ts and the campaign sender.

const PAGE_SIZES = [25, 50, 100];
const CONSENT_TEXT: Record<Consent, string> = { proven: "Ja", stated: "Niet aantoonbaar", pending: "In afwachting", none: "Afgemeld" };
const CONSENT_TONE: Record<Consent, string> = { proven: "is-ok", stated: "is-off", pending: "is-warn", none: "is-off" };
const date = (iso: string) => {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? new Date(t).toLocaleDateString("nl-NL", { day: "numeric", month: "short", year: "numeric" }) : "—";
};
const relative = (iso: string) => {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "—";
  const d = Math.floor((Date.now() - t) / 86400000);
  return d <= 0 ? "Vandaag" : d === 1 ? "Gisteren" : d < 30 ? `${d} dagen geleden` : date(iso);
};
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

type ConsentFilter = "all" | Consent;
type Column = { key: SortKey; label: string };
const COLUMNS: Column[] = [
  { key: "name", label: "Naam" },
  { key: "email", label: "E-mail" },
  { key: "phone", label: "Telefoon" },
  { key: "group", label: "Segment en tags" },
  { key: "source", label: "Bron" },
];
const SORTS: Column[] = [...COLUMNS, { key: "createdAt", label: "Toegevoegd" }, { key: "activity", label: "Laatste activiteit" }];

export function ContactsManager() {
  const { data, save } = useWorkspace();
  const router = useRouter();
  const contacts = data.contacts;
  const [demo, setDemo] = useState(false);
  useEffect(() => setDemo(isBrowserDemo()), []);
  const [tab, setTab] = useState<"contacts" | "sources">("contacts");
  const [search, setSearch] = useState("");
  const [source, setSource] = useState("all");
  const [segment, setSegment] = useState("all");
  const [consent, setConsent] = useState<ConsentFilter>("all");
  const [only, setOnly] = useState<Set<string> | null>(null);
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({ key: "createdAt", dir: "desc" });
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [message, setMessage] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Contact | null>(null);
  const [importSheet, setImportSheet] = useState<ParsedSheet | null>(null);
  const [importFileName, setImportFileName] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [analysisOpen, setAnalysisOpen] = useState(false);
  const [consentFor, setConsentFor] = useState<Contact | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Contact | "bulk" | null>(null);
  const [prompt, setPrompt] = useState<{ kind: "tag" | "segment" | "source"; target: "bulk" | Contact } | null>(null);
  const [draft, setDraft] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  const folders = useMemo(() => sourceFolders(contacts).filter((f) => f.count), [contacts]);
  const folderIds = useMemo(() => sourceFolders(contacts).map((f) => f.id).filter((id) => id !== OTHER_SOURCE), [contacts]);
  const groups = useMemo(() => distinctGroups(contacts).filter((g) => g !== NEWSLETTER_GROUP), [contacts]);
  const allGroups = useMemo(() => distinctGroups(contacts), [contacts]);
  const tags = useMemo(() => distinctTags(contacts), [contacts]);
  const sourceName = (c: Contact) => sourceLabel(originOf(c));

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const list = contacts.filter((c) => {
      if (only && !only.has(c.id)) return false;
      if (source !== "all" && originOf(c) !== source) return false;
      if (segment !== "all") {
        if (segment.startsWith("tag:")) {
          if (!(c.tags || []).includes(segment.slice(4))) return false;
        } else if (segment === "none" ? !!c.group : c.group !== segment) return false;
      }
      if (consent !== "all" && consentOf(c) !== consent) return false;
      if (!term) return true;
      return [contactName(c), c.email, c.phone || "", c.company || "", c.group || "", ...(c.tags || [])].some((v) => v.toLowerCase().includes(term));
    });
    return sortContacts(list, sort.key, sort.dir, (c) => sourceLabel(originOf(c)));
  }, [contacts, search, source, segment, consent, only, sort]);

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, pages - 1);
  const rows = filtered.slice(current * pageSize, current * pageSize + pageSize);
  const filtersOn = !!search || source !== "all" || segment !== "all" || consent !== "all" || !!only;
  // A new filter starts at page 1.
  useEffect(() => setPage(0), [search, source, segment, consent, only, pageSize]);

  async function persist(next: Contact[], msg: string) {
    const ok = await save({ ...data, contacts: next });
    if (ok) setMessage(msg);
    return !!ok;
  }
  function upsert(contact: Contact) {
    const exists = contacts.some((c) => c.id === contact.id);
    void persist(exists ? contacts.map((c) => (c.id === contact.id ? contact : c)) : [contact, ...contacts], exists ? "Contact bijgewerkt." : "Contact toegevoegd.");
    setFormOpen(false);
    setEditing(null);
  }
  async function handleFile(file: File | undefined) {
    if (!file) return;
    setMessage("");
    try {
      const sheet = await parseContactFile(file);
      if (!sheet.headers.length) return setMessage("Kon geen kolommen vinden in dit bestand. Zet de kolomnamen in de eerste rij.");
      setImportSheet(sheet);
      setImportFileName(file.name);
      setImportOpen(true);
    } catch {
      setMessage("Dit bestand kon niet worden gelezen. Gebruik een .xlsx-, .xls- of .csv-bestand.");
    } finally {
      if (fileInput.current) fileInput.current.value = "";
    }
  }
  async function handleImport(imported: Contact[], updated: Contact[], s: ImportSummary) {
    const byId = new Map(updated.map((c) => [c.id, c]));
    const ok = await persist([...imported, ...contacts.map((c) => byId.get(c.id) || c)], `${plural(imported.length, "contact", "contacten")} geïmporteerd.`);
    setImportSheet(null);
    if (ok) setSummary(s);
  }
  const targetIds = (t: "bulk" | Contact) => (t === "bulk" ? selected : new Set([t.id]));
  function applyPrompt() {
    if (!prompt) return;
    const ids = targetIds(prompt.target);
    const value = prompt.kind === "tag" ? cleanTag(draft) : prompt.kind === "source" ? normalizeOrigin(draft) : draft.trim().slice(0, 60);
    if (!value) return;
    const next = contacts.map((c) => (!ids.has(c.id) ? c : prompt.kind === "tag" ? addTag(c, value) : prompt.kind === "source" ? { ...c, origin: value } : { ...c, group: value }));
    const what = prompt.kind === "tag" ? `Tag '${value}' toegevoegd aan` : prompt.kind === "source" ? `Bron '${sourceLabel(value)}' gezet voor` : `Segment '${value}' gezet voor`;
    void persist(next, `${what} ${plural(ids.size, "contact", "contacten")}.`);
    setPrompt(null);
    setDraft("");
    if (prompt.target === "bulk") setSelected(new Set());
  }
  function removeTag(c: Contact, tag: string) {
    void persist(
      contacts.map((x) => (x.id === c.id ? { ...x, tags: (x.tags || []).filter((t) => t !== tag) } : x)),
      `Tag '${tag}' verwijderd bij ${contactName(c)}.`,
    );
  }
  function confirmDelete() {
    if (deleteTarget === "bulk") {
      void persist(contacts.filter((c) => !selected.has(c.id)), `${plural(selected.size, "contact", "contacten")} verwijderd.`);
      setSelected(new Set());
    } else if (deleteTarget) void persist(contacts.filter((c) => c.id !== deleteTarget.id), "Contact verwijderd.");
    setDeleteTarget(null);
  }
  function exportCsv(list: Contact[]) {
    const blob = new Blob([contactsCsv(list, sourceName)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `mafix-contacten-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    setMessage(`${plural(list.length, "contact", "contacten")} geëxporteerd.`);
  }
  // Hand a segment or tag to the e-mail wizard; the wizard shows the same
  // selection and the live number of contacts that may receive the mail.
  function startCampaign(filter: string) {
    router.push("/email?tab=assist&audience=" + encodeURIComponent(audienceForFilter(filter)));
  }
  function useInCampaign() {
    const chosen = contacts.filter((c) => selected.has(c.id));
    const g = new Set(chosen.map((c) => c.group || ""));
    if (g.size > 1) return setMessage("Je selectie bevat meerdere segmenten. Filter eerst op één segment, of kies de doelgroep zelf bij E-mailmarketing.");
    if (!chosen[0]?.group) return setMessage("Deze contacten hebben nog geen segment. Geef ze eerst een segment, dan kun je er een e-mail naar sturen.");
    startCampaign(chosen[0].group);
  }
  // How many of the contacts in view may really receive a campaign (one per e-mail address).
  const mailable = useMemo(() => new Set(filtered.filter((c) => consentOf(c) === "proven").map((c) => c.email.trim().toLowerCase())).size, [filtered]);
  const segmentChosen = segment !== "all" && segment !== "none";
  const allOnPage = rows.length > 0 && rows.every((c) => selected.has(c.id));
  function togglePage() {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allOnPage) rows.forEach((c) => next.delete(c.id));
      else rows.forEach((c) => next.add(c.id));
      return next;
    });
  }
  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  function clearFilters() {
    setSearch("");
    setSource("all");
    setSegment("all");
    setConsent("all");
    setOnly(null);
  }
  const sortBy = (key: SortKey) => setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "createdAt" || key === "activity" ? "desc" : "asc" }));
  const header = (key: SortKey, label: string) => (
    <th key={key} scope="col" aria-sort={sort.key === key ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}>
      <button type="button" className="ct-sort" onClick={() => sortBy(key)}>
        {label}
        {sort.key === key && (sort.dir === "asc" ? <ArrowUp size={13} aria-hidden="true" /> : <ArrowDown size={13} aria-hidden="true" />)}
      </button>
    </th>
  );
  const openAdd = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const ask = (kind: "tag" | "segment" | "source", target: "bulk" | Contact) => {
    setDraft(kind === "segment" && target !== "bulk" ? target.group || "" : "");
    setPrompt({ kind, target });
  };

  return (
    <div className="ct">
      <div className="ct-bar">
        <div className="ct-tabs" role="tablist" aria-label="Contacten">
          <button type="button" role="tab" aria-selected={tab === "contacts"} onClick={() => setTab("contacts")}>
            Contacten <span className="ct-tab-count">{contacts.length}</span>
          </button>
          <button type="button" role="tab" aria-selected={tab === "sources"} onClick={() => setTab("sources")}>
            Bronnen
          </button>
        </div>
        <div className="ct-actions">
          <input ref={fileInput} type="file" accept=".xlsx,.xls,.csv" hidden onChange={(e) => void handleFile(e.target.files?.[0])} />
          {contacts.length > 0 && (
            <button type="button" className="button secondary" onClick={() => setAnalysisOpen(true)}>
              <Sparkles size={15} aria-hidden="true" /> Analyseer contacten
            </button>
          )}
          <button type="button" className="button secondary" onClick={() => fileInput.current?.click()}>
            <FileSpreadsheet size={15} aria-hidden="true" /> Importeren
          </button>
          <button type="button" className="button primary" onClick={openAdd}>
            <Plus size={15} aria-hidden="true" /> Contact toevoegen
          </button>
        </div>
      </div>

      <p role="status" className="ct-message" hidden={!message}>
        {message}
        {message && (
          <button type="button" aria-label="Melding sluiten" onClick={() => setMessage("")}>
            <X size={14} />
          </button>
        )}
      </p>

      {tab === "sources" ? (
        <SourcesPanel demo={demo} business={data.profile.name} onMessage={setMessage} onSynced={() => window.dispatchEvent(new Event("mafix:workspace-reload"))} />
      ) : contacts.length === 0 ? (
        <section className="ct-card ct-empty is-large">
          <span className="ct-empty-icon" aria-hidden="true">
            <Users size={20} />
          </span>
          <strong>Nog geen contacten</strong>
          <p>Voeg klanten toe, importeer een Excel- of CSV-bestand, of koppel een bron die automatisch bijwerkt.</p>
          <div className="ct-empty-actions">
            <button type="button" className="button secondary" onClick={() => fileInput.current?.click()}>
              <FileSpreadsheet size={15} aria-hidden="true" /> Importeren
            </button>
            <button type="button" className="button secondary" onClick={() => setTab("sources")}>
              Bron koppelen
            </button>
            <button type="button" className="button primary" onClick={openAdd}>
              <Plus size={15} aria-hidden="true" /> Contact toevoegen
            </button>
          </div>
        </section>
      ) : (
        <section className="ct-card ct-table-card">
          {selected.size > 0 ? (
            <div className="ct-toolbar is-bulk" role="region" aria-label="Bulkacties">
              <span className="ct-selected">
                {plural(selected.size, "contact", "contacten")} geselecteerd
                {selected.size < filtered.length && (
                  <button type="button" className="ct-link" onClick={() => setSelected(new Set(filtered.map((c) => c.id)))}>
                    Selecteer alle {filtered.length}
                  </button>
                )}
              </span>
              <div className="ct-bulk-actions">
                <button type="button" className="button secondary" onClick={() => ask("tag", "bulk")}>
                  <Tag size={14} aria-hidden="true" /> Tag toevoegen
                </button>
                <button type="button" className="button secondary" onClick={() => ask("segment", "bulk")}>
                  <Users size={14} aria-hidden="true" /> Segment
                </button>
                <button type="button" className="button secondary" onClick={() => exportCsv(contacts.filter((c) => selected.has(c.id)))}>
                  <Download size={14} aria-hidden="true" /> Exporteren
                </button>
                <Menu
                  label="Meer bulkacties"
                  className="ct-row-menu"
                  trigger={<MoreHorizontal size={16} />}
                  items={[
                    { label: "Bron wijzigen", icon: <FolderInput size={15} />, onSelect: () => ask("source", "bulk") },
                    { label: "Gebruik in campagne", icon: <Mail size={15} />, onSelect: useInCampaign },
                    { type: "separator" },
                    { label: "Verwijderen", icon: <Trash2 size={15} />, danger: true, onSelect: () => setDeleteTarget("bulk") },
                  ]}
                />
                <button type="button" className="ct-icon-btn" aria-label="Selectie opheffen" title="Selectie opheffen" onClick={() => setSelected(new Set())}>
                  <X size={16} />
                </button>
              </div>
            </div>
          ) : (
            <div className="ct-toolbar">
              <label className="ct-search">
                <Search size={15} aria-hidden="true" />
                <span className="sr-only">Zoek contacten</span>
                <input type="search" placeholder="Zoek op naam, e-mail, telefoon of tag" value={search} onChange={(e) => setSearch(e.target.value)} />
              </label>
              <FilterBar label="Filteren en sorteren" active={[source, segment, consent].filter((v) => v !== "all").length + (only ? 1 : 0)}>
                <label className="ct-select">
                  <span className="sr-only">Bron</span>
                  <select value={source} onChange={(e) => setSource(e.target.value)}>
                    <option value="all">Alle bronnen</option>
                    {folders.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label} ({f.count})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="ct-select">
                  <span className="sr-only">Segment of tag</span>
                  <select value={segment} onChange={(e) => setSegment(e.target.value)}>
                    <option value="all">Alle segmenten en tags</option>
                    {allGroups.length > 0 && (
                      <optgroup label="Segmenten">
                        {allGroups.map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                        <option value="none">Zonder segment</option>
                      </optgroup>
                    )}
                    {tags.length > 0 && (
                      <optgroup label="Tags">
                        {tags.map((t) => (
                          <option key={t} value={"tag:" + t}>
                            {t}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </label>
                <label className="ct-select">
                  <span className="sr-only">Marketingtoestemming</span>
                  <select value={consent} onChange={(e) => setConsent(e.target.value as ConsentFilter)}>
                    <option value="all">Alle toestemmingen</option>
                    <option value="proven">Toestemming: ja</option>
                    <option value="pending">In afwachting</option>
                    <option value="stated">Niet aantoonbaar</option>
                    <option value="none">Afgemeld</option>
                  </select>
                </label>
                {filtersOn && (
                  <button type="button" className="ct-link" onClick={clearFilters}>
                    {only ? "Toon alle contacten" : "Filters wissen"}
                  </button>
                )}
                {/* On a computer you sort with the column titles. */}
                <div className="ct-sort-by mb-only">
                  <select aria-label="Sorteren op" value={sort.key} onChange={(e) => sortBy(e.target.value as SortKey)}>
                    {SORTS.map((s) => (
                      <option key={s.key} value={s.key}>
                        Sorteer op {s.label.toLowerCase()}
                      </option>
                    ))}
                  </select>
                  <button type="button" className="button secondary" aria-label={sort.dir === "asc" ? "Oplopend, omdraaien" : "Aflopend, omdraaien"} onClick={() => sortBy(sort.key)}>
                    {sort.dir === "asc" ? <ArrowUp size={16} aria-hidden="true" /> : <ArrowDown size={16} aria-hidden="true" />}
                  </button>
                </div>
              </FilterBar>
              {segmentChosen && (
                <button type="button" className="button secondary ct-export ct-campaign" onClick={() => startCampaign(segment)} disabled={!mailable} title={mailable ? undefined : "Niemand in deze selectie heeft aantoonbare marketingtoestemming."}>
                  <Mail size={14} aria-hidden="true" /> E-mail naar dit segment
                </button>
              )}
              <button type="button" className="button secondary ct-export" onClick={() => exportCsv(filtered)} disabled={!filtered.length}>
                <Download size={14} aria-hidden="true" /> Exporteren
              </button>
            </div>
          )}

          <div className="ct-scroll">
            <table className="ct-table">
              <caption className="sr-only">Contacten, gesorteerd op {sort.key}</caption>
              <thead>
                <tr>
                  <th scope="col" className="ct-check-col">
                    <label className="mb-check">
                      <input type="checkbox" aria-label="Selecteer alle contacten op deze pagina" checked={allOnPage} onChange={togglePage} />
                      <span className="mb-only" aria-hidden="true">Alles op deze pagina</span>
                    </label>
                  </th>
                  {COLUMNS.map((c) => header(c.key, c.label))}
                  <th scope="col">Toestemming</th>
                  {header("createdAt", "Toegevoegd")}
                  {header("activity", "Laatste activiteit")}
                  <th scope="col" className="ct-menu-col">
                    <span className="sr-only">Acties</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => {
                  const k = consentOf(c);
                  return (
                    <tr key={c.id} aria-selected={selected.has(c.id)}>
                      <td className="ct-check-col">
                        <label className="mb-check">
                          <input type="checkbox" aria-label={"Selecteer " + contactName(c)} checked={selected.has(c.id)} onChange={() => toggle(c.id)} />
                        </label>
                      </td>
                      <td className="ct-name">
                        <button
                          type="button"
                          className="ct-name-btn"
                          onClick={() => {
                            setEditing(c);
                            setFormOpen(true);
                          }}
                        >
                          {contactName(c)}
                        </button>
                        {c.company && <small>{c.company}</small>}
                      </td>
                      <td className="ct-email">{c.email}</td>
                      <td className="ct-nowrap ct-phone">{c.phone || <span className="ct-none">—</span>}</td>
                      <td className="ct-groups">
                        <span className="ct-tags">
                          {c.group && <span className="ct-segment">{c.group}</span>}
                          {(c.tags || []).slice(0, 3).map((t) => (
                            <span key={t} className="ct-tag">
                              {t}
                              <button type="button" aria-label={`Tag ${t} verwijderen`} onClick={() => removeTag(c, t)}>
                                <X size={10} />
                              </button>
                            </span>
                          ))}
                          {(c.tags || []).length > 3 && <span className="ct-more">+{(c.tags || []).length - 3}</span>}
                          {!c.group && !(c.tags || []).length && <span className="ct-none">—</span>}
                        </span>
                      </td>
                      <td className="ct-nowrap ct-source">{sourceName(c)}</td>
                      <td className="ct-consent">
                        <span className={"ct-pill " + CONSENT_TONE[k]} title={CONSENT_LABEL[k]}>
                          {CONSENT_TEXT[k]}
                        </span>
                      </td>
                      <td className="ct-nowrap ct-muted ct-added">{date(c.createdAt)}</td>
                      <td className="ct-nowrap ct-muted ct-activity">{relative(lastActivity(c))}</td>
                      <td className="ct-menu-col">
                        <Menu
                          label={"Acties voor " + contactName(c)}
                          className="ct-row-menu"
                          trigger={<MoreHorizontal size={16} />}
                          items={[
                            { label: "Bewerken", icon: <Pencil size={15} />, onSelect: () => (setEditing(c), setFormOpen(true)) },
                            { label: "Tag toevoegen", icon: <Tag size={15} />, onSelect: () => ask("tag", c) },
                            { label: "Segment kiezen", icon: <Users size={15} />, onSelect: () => ask("segment", c) },
                            ...(c.newsletter ? [{ label: "Toestemming bekijken", icon: <ShieldCheck size={15} />, onSelect: () => setConsentFor(c) }] : []),
                            { type: "separator" as const },
                            { label: "Verwijderen", icon: <Trash2 size={15} />, danger: true, onSelect: () => setDeleteTarget(c) },
                          ]}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!filtered.length && (
              <div className="ct-empty">
                <strong>Geen contacten gevonden</strong>
                <p>Pas je zoekterm of filters aan.</p>
                <button type="button" className="button secondary" onClick={clearFilters}>
                  Filters wissen
                </button>
              </div>
            )}
          </div>

          {filtered.length > 0 && (
            <footer className="ct-pager">
              <span className="ct-muted">
                {current * pageSize + 1}–{Math.min(filtered.length, (current + 1) * pageSize)} van {filtered.length}
                {filtered.length !== contacts.length && ` (van ${contacts.length} totaal)`}
                {" · "}
                {mailable === 0 ? "niemand" : mailable === 1 ? "1 contact" : `${mailable} contacten`} met aantoonbare toestemming voor campagnes
              </span>
              <div className="ct-pager-controls">
                <label className="ct-select is-small">
                  <span>Per pagina</span>
                  <select aria-label="Contacten per pagina" value={pageSize} onChange={(e) => setPageSize(Number(e.target.value))}>
                    {PAGE_SIZES.map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
                <span className="ct-muted">
                  Pagina {current + 1} van {pages}
                </span>
                <button type="button" className="ct-icon-btn" aria-label="Vorige pagina" disabled={current === 0} onClick={() => setPage(current - 1)}>
                  <ChevronLeft size={16} />
                </button>
                <button type="button" className="ct-icon-btn" aria-label="Volgende pagina" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>
                  <ChevronRight size={16} />
                </button>
              </div>
            </footer>
          )}
        </section>
      )}

      <ContactFormDialog
        open={formOpen}
        contact={editing}
        groups={groups}
        sources={folderIds}
        defaultOrigin={source !== "all" && source !== OTHER_SOURCE ? source : undefined}
        existingEmails={contacts.filter((c) => c.id !== editing?.id).map((c) => c.email.toLowerCase())}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        onSave={upsert}
      />
      <ImportWizard
        open={importOpen}
        sheet={importSheet}
        fileName={importFileName}
        existingContacts={contacts}
        sources={folderIds}
        onClose={() => setImportOpen(false)}
        onImport={handleImport}
      />
      <CtDialog
        open={!!summary}
        onClose={() => setSummary(null)}
        title="Import voltooid"
        description={summary?.fileName}
        footer={
          <button type="button" className="button primary" onClick={() => setSummary(null)}>
            Klaar
          </button>
        }
      >
        {summary && (
          <>
            <div className="ct-summary">
              <div>
                <strong>{summary.added}</strong>
                <span>toegevoegd</span>
              </div>
              <div>
                <strong>{summary.updated}</strong>
                <span>bijgewerkt</span>
              </div>
              <div>
                <strong>{summary.skipped}</strong>
                <span>overgeslagen</span>
              </div>
            </div>
            {summary.reasons.length > 0 && (
              <ul className="ct-reasons">
                {summary.reasons.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            )}
            {summary.consent ? (
              <p className="ct-muted">Je gaf aan dat deze mensen toestemming gaven. Ze staan als &ldquo;Ingeschreven&rdquo;, maar campagnes via Mafix gaan alleen naar aantoonbare aanmeldingen via een formulier.</p>
            ) : (
              <p className="ct-muted">Nieuwe contacten staan op &ldquo;Niet bevestigd&rdquo; en ontvangen geen marketingmails tot ze zelf toestemming geven.</p>
            )}
          </>
        )}
      </CtDialog>
      <AnalysisDialog
        open={analysisOpen}
        contacts={contacts}
        demo={demo}
        sourceName={sourceName}
        onClose={() => setAnalysisOpen(false)}
        onApply={persist}
        onShowIncomplete={(ids) => {
          setAnalysisOpen(false);
          clearFilters();
          setOnly(new Set(ids));
          setMessage(`${plural(ids.length, "onvolledig contact", "onvolledige contacten")} getoond.`);
        }}
      />
      {consentFor && (
        <ConsentDialog
          contact={consentFor}
          canEdit
          onClose={() => setConsentFor(null)}
          onErased={() => {
            const gone = consentFor;
            setConsentFor(null);
            void persist(contacts.filter((c) => c.id !== gone.id), "De gegevens van " + gone.email + " zijn gewist.");
          }}
        />
      )}
      <ConfirmDialog
        open={prompt !== null}
        onClose={() => setPrompt(null)}
        title={prompt?.kind === "tag" ? "Tag toevoegen" : prompt?.kind === "source" ? "Bron wijzigen" : "Segment kiezen"}
        confirmLabel="Toepassen"
        onConfirm={applyPrompt}
      >
        <label>
          {prompt?.kind === "tag" ? "Tag" : prompt?.kind === "source" ? "Bron" : "Segment"}
          <input
            list="ct-prompt-list"
            value={draft}
            maxLength={prompt?.kind === "tag" ? 40 : 60}
            autoFocus
            placeholder={prompt?.kind === "tag" ? "Bijv. Lunchklant, Evenement 2026" : prompt?.kind === "source" ? "Bijv. Thuisbezorgd of Website" : "Bijv. Vaste klanten, Nieuw, Inactief"}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && applyPrompt()}
          />
          <datalist id="ct-prompt-list">
            {(prompt?.kind === "tag" ? tags : prompt?.kind === "source" ? folderIds.map(sourceLabel) : [...new Set(["Vaste klanten", "Nieuw", "Inactief", "Klant", ...groups])]).map((v) => (
              <option key={v} value={v} />
            ))}
          </datalist>
        </label>
        {prompt?.kind === "segment" && <p className="field-note">Segmenten kies je bij E-mailmarketing als doelgroep. De standaardsegmenten Vaste klanten, Nieuw, Inactief en Klant herkent Mafix automatisch.</p>}
      </ConfirmDialog>
      <ConfirmDialog open={deleteTarget !== null} onClose={() => setDeleteTarget(null)} title="Contact verwijderen?" confirmLabel="Verwijderen" danger onConfirm={confirmDelete}>
        <p>
          {deleteTarget === "bulk"
            ? `Weet je zeker dat je ${plural(selected.size, "contact", "contacten")} wilt verwijderen? Dit kan niet ongedaan worden gemaakt.`
            : `Weet je zeker dat je “${deleteTarget ? contactName(deleteTarget) : ""}” wilt verwijderen? Dit kan niet ongedaan worden gemaakt.`}
        </p>
      </ConfirmDialog>
    </div>
  );
}
