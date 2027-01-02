"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { NotebookPen, Pin, PinOff, Plus, Search, Sparkles, Trash2 } from "lucide-react";
import { useWorkspace } from "@/components/workspace-provider";
import { ConfirmDialog } from "@/components/account/confirm-dialog";
import { NOTE_LIMIT, sortNotes, type Note } from "@/lib/studio-board";

// Content Studio → Notities: simple notes (title and text), pinned first,
// searchable. Stored in the workspace document (workspace.notes).

const fmt = (iso: string) => new Date(iso).toLocaleDateString("nl-NL", { day: "numeric", month: "short", year: "numeric" });

export function NotesBoard() {
  const { data, save } = useWorkspace();
  const notes = useMemo(() => data.notes || [], [data.notes]);
  const [query, setQuery] = useState("");
  const [edit, setEdit] = useState<{ id?: string; title: string; body: string; pinned: boolean } | null>(null);
  const [remove, setRemove] = useState<Note | null>(null);
  const [error, setError] = useState("");
  const shown = sortNotes(notes, query);

  async function submit() {
    if (!edit || (!edit.title.trim() && !edit.body.trim())) return;
    const now = new Date().toISOString();
    const fields = { title: edit.title.trim().slice(0, 160), body: edit.body.slice(0, 10000), pinned: edit.pinned };
    if (!edit.id && notes.length >= NOTE_LIMIT) return setError(`Je kunt ${NOTE_LIMIT} notities bewaren. Verwijder eerst een oude notitie.`);
    const next = edit.id ? notes.map((n) => (n.id === edit.id ? { ...n, ...fields, updatedAt: now } : n)) : [{ id: crypto.randomUUID(), ...fields, createdAt: now, updatedAt: now }, ...notes];
    const ok = await save({ ...data, notes: next }, edit.id ? "Notitie opgeslagen" : "Notitie bewaard");
    if (ok) (setEdit(null), setError(""));
  }
  const togglePin = (n: Note) => save({ ...data, notes: notes.map((x) => (x.id === n.id ? { ...x, pinned: !x.pinned, updatedAt: new Date().toISOString() } : x)) }, n.pinned ? "Notitie losgemaakt" : "Notitie vastgepind");

  return (
    <div className="sx-notes">
      <div className="sx-toolbar">
        <label className="sx-search">
          <Search size={15} aria-hidden="true" />
          <span className="sr-only">Zoek in notities</span>
          <input type="search" value={query} placeholder="Zoek in je notities" onChange={(e) => setQuery(e.target.value)} />
        </label>
        <button type="button" className="button primary" onClick={() => setEdit({ title: "", body: "", pinned: false })} disabled={!!edit && !edit.id}>
          <Plus size={15} /> Nieuwe notitie
        </button>
      </div>
      {error && (
        <p className="cp-error" role="alert">
          {error}
        </p>
      )}

      {edit && (
        <form
          className="st2-panel sx-form"
          aria-label={edit.id ? "Notitie bewerken" : "Nieuwe notitie"}
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <label>
            Titel
            <input value={edit.title} maxLength={160} autoFocus placeholder="Bijv. Ideeën voor de zomeractie" onChange={(e) => setEdit({ ...edit, title: e.target.value })} />
          </label>
          <label>
            Tekst
            <textarea rows={6} value={edit.body} maxLength={10000} onChange={(e) => setEdit({ ...edit, body: e.target.value })} />
          </label>
          <label className="sx-check">
            <input type="checkbox" checked={edit.pinned} onChange={(e) => setEdit({ ...edit, pinned: e.target.checked })} /> Vastpinnen bovenaan
          </label>
          <div className="sx-form-actions">
            <button type="button" className="button secondary" onClick={() => setEdit(null)}>
              Annuleren
            </button>
            <button type="submit" className="button primary" disabled={!edit.title.trim() && !edit.body.trim()}>
              Opslaan
            </button>
          </div>
        </form>
      )}

      {!shown.length ? (
        <div className="st2-panel st2-empty">
          <NotebookPen size={22} aria-hidden="true" />
          <p>{notes.length ? "Geen notities gevonden voor deze zoekopdracht." : "Nog geen notities. Bewaar hier losse gedachten, afspraken of teksten die je later wilt gebruiken."}</p>
        </div>
      ) : (
        <ul className="sx-note-grid">
          {shown.map((n) => (
            <li key={n.id} className={"sx-note" + (n.pinned ? " is-pinned" : "")}>
              <button type="button" className="sx-note-open" onClick={() => setEdit({ id: n.id, title: n.title, body: n.body, pinned: n.pinned })}>
                <strong>{n.title || "Zonder titel"}</strong>
                {n.body && <span>{n.body.slice(0, 260)}</span>}
                <small>{fmt(n.updatedAt)}</small>
              </button>
              <div className="sx-note-actions">
                <button type="button" className="ui-icon-button" aria-label={(n.pinned ? "Losmaken: " : "Vastpinnen: ") + (n.title || "notitie")} aria-pressed={n.pinned} onClick={() => void togglePin(n)}>
                  {n.pinned ? <PinOff size={14} /> : <Pin size={14} />}
                </button>
                <button type="button" className="ui-icon-button" aria-label={"Verwijder " + (n.title || "notitie")} onClick={() => setRemove(n)}>
                  <Trash2 size={14} />
                </button>
              </div>
              <Link className="sx-note-make" href={"/studio?" + new URLSearchParams({ brief: [n.title, n.body].filter(Boolean).join(". ").slice(0, 700) })}>
                <Sparkles size={14} aria-hidden="true" /> Hiermee maken
              </Link>
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={!!remove}
        onClose={() => setRemove(null)}
        title="Notitie verwijderen?"
        confirmLabel="Verwijderen"
        danger
        onConfirm={async () => {
          const r = remove;
          setRemove(null);
          if (r) await save({ ...data, notes: notes.filter((n) => n.id !== r.id) }, "Notitie verwijderd");
        }}
      >
        Weet je zeker dat je deze notitie wilt verwijderen? Dit kan niet ongedaan worden gemaakt.
      </ConfirmDialog>
    </div>
  );
}
