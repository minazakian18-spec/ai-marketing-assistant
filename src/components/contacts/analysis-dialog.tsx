"use client";
import { useEffect, useMemo, useState } from "react";
import { Check, Copy, Tag, UserX, Users } from "lucide-react";
import { CtDialog } from "./ct-dialog";
import {
  ANALYSIS_SEGMENTS,
  SEGMENT_HELP,
  addTag,
  analysisFeatures,
  findDuplicates,
  findIncomplete,
  fullName,
  mergeGroup,
  ruleSegment,
  type AnalysisSegment,
} from "@/lib/contact-analysis";
import type { Contact } from "@/lib/types";

type Proposal = {
  ai: boolean;
  note: string;
  summary: string;
  segment: Map<string, AnalysisSegment>;
  tags: { tag: string; reason: string; ids: string[] }[];
};

const REASON: Record<string, string> = { email: "Zelfde e-mailadres", phone: "Zelfde telefoonnummer", name: "Zelfde naam" };

/**
 * "Analyseer contacten": segments (AI on pseudonymised data, else fixed rules),
 * tag suggestions, duplicates and incomplete contacts. Nothing changes until
 * the user applies a part; every part can be applied on its own.
 */
export function AnalysisDialog({
  open,
  contacts,
  demo,
  sourceName,
  onClose,
  onApply,
  onShowIncomplete,
}: {
  open: boolean;
  contacts: Contact[];
  demo: boolean;
  sourceName: (c: Contact) => string;
  onClose: () => void;
  onApply: (next: Contact[], message: string) => Promise<boolean>;
  onShowIncomplete: (ids: string[]) => void;
}) {
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [busy, setBusy] = useState(false);
  const [chosen, setChosen] = useState<Set<AnalysisSegment>>(new Set(ANALYSIS_SEGMENTS));
  const [done, setDone] = useState<Set<string>>(new Set());

  const duplicates = useMemo(() => (open ? findDuplicates(contacts) : []), [open, contacts]);
  const incomplete = useMemo(() => (open ? findIncomplete(contacts) : []), [open, contacts]);
  const byId = useMemo(() => new Map(contacts.map((c) => [c.id, c])), [contacts]);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setProposal(null);
    setDone(new Set());
    setChosen(new Set(ANALYSIS_SEGMENTS));
    const rules = new Map(contacts.map((c) => [c.id, ruleSegment(c)]));
    const fallback = (note: string): Proposal => ({ ai: false, note, summary: "", segment: rules, tags: [] });
    if (demo) {
      setProposal(fallback("Testmodus: de indeling is gemaakt met vaste regels, zonder AI. Met een echt account stelt Mavix AI de segmenten en tags voor."));
      return;
    }
    setBusy(true);
    const features = analysisFeatures(contacts, sourceName);
    fetch("/api/contacts/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
      body: JSON.stringify({ contacts: features }),
    })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || "De AI-analyse is niet gelukt.");
        const a = d.analysis as { segments: { segment: AnalysisSegment; members: number[] }[]; tags: { tag: string; reason: string; members: number[] }[]; summary: string };
        const segment = new Map(rules);
        for (const s of a.segments) for (const i of s.members) if (contacts[i]) segment.set(contacts[i].id, s.segment);
        const extra = contacts.length > features.length ? ` De eerste ${features.length} contacten zijn met AI ingedeeld, de rest met vaste regels.` : "";
        if (alive)
          setProposal({
            ai: true,
            note: "Mavix AI zag alleen geanonimiseerde gegevens (aantal dagen, bron, segment, tags), geen namen of adressen." + extra,
            summary: a.summary,
            segment,
            tags: a.tags.map((t) => ({ tag: t.tag, reason: t.reason, ids: t.members.map((i) => contacts[i]?.id).filter(Boolean) as string[] })),
          });
      })
      .catch((e: Error) => alive && setProposal(fallback(e.message + " Hieronder staat de indeling op basis van vaste regels.")))
      .finally(() => alive && setBusy(false));
    return () => {
      alive = false;
    };
    // Runs once per opening; later edits in the dialog must not re-run the AI.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const counts = useMemo(() => {
    const out = new Map<AnalysisSegment, { total: number; changes: number }>();
    for (const s of ANALYSIS_SEGMENTS) out.set(s, { total: 0, changes: 0 });
    if (!proposal) return out;
    for (const c of contacts) {
      const s = proposal.segment.get(c.id);
      if (!s) continue;
      const v = out.get(s)!;
      v.total++;
      if (c.group !== s) v.changes++;
    }
    return out;
  }, [proposal, contacts]);

  async function applySegments() {
    if (!proposal) return;
    let n = 0;
    const next = contacts.map((c) => {
      const s = proposal.segment.get(c.id);
      if (!s || !chosen.has(s) || c.group === s) return c;
      n++;
      // A custom group the user made is kept as a tag, not lost.
      const kept = c.group && !(ANALYSIS_SEGMENTS as readonly string[]).includes(c.group) ? addTag(c, c.group) : c;
      return { ...kept, group: s };
    });
    if (!n) return;
    if (await onApply(next, `${n} ${n === 1 ? "contact" : "contacten"} in een segment geplaatst. Je vindt de segmenten bij E-mailmarketing → Doelgroep.`)) setDone((d) => new Set(d).add("segments"));
  }
  async function applyTag(t: Proposal["tags"][number]) {
    const ids = new Set(t.ids);
    const next = contacts.map((c) => (ids.has(c.id) ? addTag(c, t.tag) : c));
    if (await onApply(next, `Tag '${t.tag}' toegevoegd aan ${ids.size} contacten.`)) setDone((d) => new Set(d).add("tag:" + t.tag));
  }
  async function merge(ids: string[], key: string) {
    const m = mergeGroup(ids.map((id) => byId.get(id)!).filter(Boolean));
    if (!m) return;
    const remove = new Set(m.remove);
    const next = contacts.filter((c) => !remove.has(c.id)).map((c) => (c.id === m.keep.id ? m.keep : c));
    if (await onApply(next, `${m.remove.length + 1} contacten samengevoegd tot ${m.keep.email}.`)) setDone((d) => new Set(d).add(key));
  }

  const changes = [...counts.entries()].filter(([s]) => chosen.has(s)).reduce((a, [, v]) => a + v.changes, 0);
  const missing = (k: "naam" | "telefoon" | "toestemming") => incomplete.filter((x) => x.missing.includes(k)).length;

  return (
    <CtDialog
      open={open}
      onClose={onClose}
      wide
      title="Analyse van je contacten"
      description={`${contacts.length} contacten bekeken. Er verandert niets tot je een voorstel toepast.`}
      footer={
        <button type="button" className="button secondary" onClick={onClose}>
          Sluiten
        </button>
      }
    >
      {!proposal || busy ? (
        <div className="ct-analysis-loading" role="status">
          <span className="ct-spinner" aria-hidden="true" />
          Mavix analyseert je contacten…
        </div>
      ) : (
        <div className="ct-analysis">
          {(proposal.summary || proposal.note) && (
            <div className="ct-analysis-note">
              {proposal.summary && <p>{proposal.summary}</p>}
              <p className="ct-muted">{proposal.note}</p>
            </div>
          )}

          <section className="ct-analysis-section" aria-labelledby="ct-seg">
            <div className="ct-analysis-head">
              <h3 id="ct-seg">
                <Users size={16} aria-hidden="true" /> Segmenten
              </h3>
              <button type="button" className="button primary" disabled={!changes || done.has("segments")} onClick={() => void applySegments()}>
                {done.has("segments") ? (
                  <>
                    <Check size={15} /> Toegepast
                  </>
                ) : changes ? (
                  `Toepassen op ${changes} ${changes === 1 ? "contact" : "contacten"}`
                ) : (
                  "Geen wijzigingen"
                )}
              </button>
            </div>
            <ul className="ct-segments">
              {ANALYSIS_SEGMENTS.map((s) => {
                const v = counts.get(s)!;
                return (
                  <li key={s}>
                    <label>
                      <input type="checkbox" checked={chosen.has(s)} onChange={(e) => setChosen((prev) => { const n = new Set(prev); if (e.target.checked) n.add(s); else n.delete(s); return n; })} />
                      <span className="ct-seg-text">
                        <strong>{s}</strong>
                        <small>{SEGMENT_HELP[s]}</small>
                      </span>
                      <span className="ct-seg-count">
                        {v.total}
                        {v.changes > 0 && <small>{v.changes} {v.changes === 1 ? "wijziging" : "wijzigingen"}</small>}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
            <p className="ct-muted">Segmenten gebruik je bij E-mailmarketing als doelgroep. Alleen contacten met marketingtoestemming ontvangen campagnes.</p>
          </section>

          <section className="ct-analysis-section" aria-labelledby="ct-tags">
            <h3 id="ct-tags">
              <Tag size={16} aria-hidden="true" /> Voorgestelde tags
            </h3>
            {proposal.tags.length ? (
              <ul className="ct-list">
                {proposal.tags.map((t) => (
                  <li key={t.tag}>
                    <span className="ct-list-main">
                      <span className="ct-tag">{t.tag}</span>
                      <small>
                        {t.ids.length} contacten · {t.reason}
                      </small>
                    </span>
                    <button type="button" className="button secondary" disabled={done.has("tag:" + t.tag)} onClick={() => void applyTag(t)}>
                      {done.has("tag:" + t.tag) ? "Toegevoegd" : "Toevoegen"}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="ct-muted">{proposal.ai ? "Geen tags die nu iets toevoegen." : "Tagvoorstellen maakt Mavix AI; in deze indeling op basis van regels zijn er geen."}</p>
            )}
          </section>

          <section className="ct-analysis-section" aria-labelledby="ct-dup">
            <h3 id="ct-dup">
              <Copy size={16} aria-hidden="true" /> Mogelijk dubbele contacten
            </h3>
            {duplicates.length ? (
              <ul className="ct-list">
                {duplicates.slice(0, 50).map((g) => {
                  const key = "dup:" + g.ids.join(",");
                  const people = g.ids.map((id) => byId.get(id)).filter(Boolean) as Contact[];
                  const can = !!mergeGroup(people);
                  return (
                    <li key={key}>
                      <span className="ct-list-main">
                        <strong>{people.map((c) => fullName(c) || c.email).join(" · ")}</strong>
                        <small>
                          {REASON[g.reason]} · {people.map((c) => c.email).join(", ")}
                          {!can && " · beide hebben een nieuwsbriefinschrijving, voeg ze zelf samen"}
                        </small>
                      </span>
                      <button type="button" className="button secondary" disabled={!can || done.has(key)} onClick={() => void merge(g.ids, key)}>
                        {done.has(key) ? "Samengevoegd" : "Samenvoegen"}
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="ct-muted">Geen dubbele contacten gevonden.</p>
            )}
            {duplicates.length > 0 && <p className="ct-muted">Samenvoegen houdt het oudste contact (of het contact met een nieuwsbriefinschrijving) en vult lege velden aan. Toestemming wordt nooit overgenomen.</p>}
          </section>

          <section className="ct-analysis-section" aria-labelledby="ct-inc">
            <div className="ct-analysis-head">
              <h3 id="ct-inc">
                <UserX size={16} aria-hidden="true" /> Onvolledige contacten
              </h3>
              {incomplete.length > 0 && (
                <button type="button" className="button secondary" onClick={() => onShowIncomplete(incomplete.map((x) => x.id))}>
                  Toon in tabel
                </button>
              )}
            </div>
            {incomplete.length ? (
              <p className="ct-muted">
                {incomplete.length} contacten missen gegevens: {missing("naam")} zonder naam, {missing("telefoon")} zonder telefoonnummer, {missing("toestemming")} zonder aantoonbare marketingtoestemming.
              </p>
            ) : (
              <p className="ct-muted">Alle contacten hebben een naam en minstens een telefoonnummer of toestemming.</p>
            )}
          </section>
        </div>
      )}
    </CtDialog>
  );
}
