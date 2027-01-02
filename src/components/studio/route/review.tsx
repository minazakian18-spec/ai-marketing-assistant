"use client";
import { useState } from "react";
import { AlertCircle, Check, ImageIcon, Loader2, Pencil, RefreshCw } from "lucide-react";
import { LibraryPicker } from "@/components/library/library-picker";
import { EMPTY_TEXTS, ROUTE_STYLES, isStory, partProblems, photoFor, sortParts, styleFor, type RoutePart, type RouteState, type RouteStyle, type RouteTexts } from "@/lib/content-route";
import { uploadImage } from "@/lib/story-image";
import type { Profile } from "@/lib/types";
import { PARTS, PartPreview } from "./parts";

// Step 4: every chosen part as it will really look, next to each other on a
// computer and one at a time on a phone. Change the text, the photo or the
// style of one part, or ask for a new version; the others stay as they are.

type Props = {
  route: RouteState;
  texts: RouteTexts;
  profile: Profile;
  busy: RoutePart[];
  locked: RoutePart[];
  shown: RoutePart;
  onShow: (p: RoutePart) => void;
  onText: <P extends RoutePart>(part: P, patch: Partial<NonNullable<RouteTexts[P]>>) => void;
  onPhoto: (part: RoutePart, src: string) => void;
  onNew: (part: RoutePart, style: RouteStyle) => void;
};

export function ReviewStep({ route, texts, profile, busy, locked, shown, onShow, onText, onPhoto, onNew }: Props) {
  const parts = sortParts(route.parts);
  const [open, setOpen] = useState<RoutePart | null>(null);
  return (
    <>
      {parts.length > 1 && (
        <div className="mr-switch" role="tablist" aria-label="Onderdeel">
          {parts.map((p) => {
            const P = PARTS[p];
            return (
              <button key={p} type="button" role="tab" aria-selected={shown === p} onClick={() => onShow(p)}>
                <P.icon size={15} aria-hidden="true" /> {P.label.replace(/^(Instagram|Facebook)-/, "").replace(/^./, (c) => c.toUpperCase())}
              </button>
            );
          })}
        </div>
      )}
      <div className={"mr-cards has-" + Math.min(parts.length, 3)}>
        {parts.map((p) => (
          <PartCard key={p} part={p} isShown={shown === p} editing={open === p} onEdit={(on) => setOpen(on ? p : null)} {...{ route, texts, profile, onText, onPhoto, onNew }} busy={busy.includes(p)} wait={busy.length > 0} locked={locked.includes(p)} />
        ))}
      </div>
    </>
  );
}

function PartCard({ part, isShown, editing, onEdit, route, texts, profile, busy, wait, locked, onText, onPhoto, onNew }: Omit<Props, "busy" | "locked" | "shown" | "onShow"> & { part: RoutePart; isShown: boolean; editing: boolean; onEdit: (on: boolean) => void; busy: boolean; wait: boolean; locked: boolean }) {
  const P = PARTS[part];
  const style = styleFor(route, part);
  const photo = photoFor(route, part);
  const written = !!texts[part];
  const problems = written && !locked ? partProblems(part, texts, photo) : [];
  return (
    <article className={"mr-card is-" + part + (isShown ? " is-shown" : "")} aria-label={P.label} aria-busy={busy}>
      <header>
        <span className={"st2-channel-icon is-" + P.tone}>
          <P.icon size={16} aria-hidden="true" />
        </span>
        <h3>{P.label}</h3>
        {locked ? (
          <span className="st2-status is-published">Geplaatst</span>
        ) : written && !busy ? (
          problems.length ? (
            <span className="mr-flag">Nog iets nodig</span>
          ) : (
            <span className="mr-flag is-ok">
              <Check size={13} aria-hidden="true" /> Klaar
            </span>
          )
        ) : null}
      </header>
      <div className="mr-card-view">
        {busy && (
          <p className="mr-writing" role="status">
            <Loader2 size={18} className="seo-spin" aria-hidden="true" /> Mafix schrijft…
          </p>
        )}
        <PartPreview part={part} texts={texts} photo={photo} style={style} profile={profile} />
      </div>
      {problems.length > 0 && !busy && (
        <ul className="mr-problems">
          {problems.map((m) => (
            <li key={m}>
              <AlertCircle size={14} aria-hidden="true" /> {m}
            </li>
          ))}
        </ul>
      )}
      {!locked && (
        <div className="mr-card-actions">
          <button type="button" className="button secondary" aria-expanded={editing} disabled={busy} onClick={() => onEdit(!editing)}>
            {editing ? <Check size={14} aria-hidden="true" /> : <Pencil size={14} aria-hidden="true" />} {editing ? "Klaar" : "Aanpassen"}
          </button>
          <button type="button" className="button secondary" disabled={wait} onClick={() => onNew(part, style)}>
            <RefreshCw size={14} aria-hidden="true" /> Nieuwe versie
          </button>
        </div>
      )}
      {editing && !busy && !locked && <PartEditor {...{ part, texts, photo, style, wait, onText, onPhoto, onNew }} />}
    </article>
  );
}

function PartEditor({ part, texts, photo, style, wait, onText, onPhoto, onNew }: Pick<Props, "texts" | "onText" | "onPhoto" | "onNew"> & { part: RoutePart; photo: string; style: RouteStyle; wait: boolean }) {
  const [picker, setPicker] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const t = { ...EMPTY_TEXTS, ...texts };
  async function upload(files: FileList | null) {
    if (!files?.[0]) return;
    setSaving(true);
    setError("");
    try {
      onPhoto(part, await uploadImage(files[0], files[0].name));
    } catch (e) {
      setError(e instanceof Error ? e.message : "De foto kon niet worden opgeslagen.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="mr-editor">
      {(part === "instagram" || part === "facebook") && (
        <label>
          Tekst
          <textarea rows={7} value={t[part].caption} onChange={(e) => onText(part, { caption: e.target.value })} />
        </label>
      )}
      {part === "instagram" && (
        <label>
          Hashtags
          <input value={t.instagram.hashtags} onChange={(e) => onText("instagram", { hashtags: e.target.value })} />
        </label>
      )}
      {isStory(part) && (
        <label>
          Tekst op de foto
          <textarea rows={2} maxLength={120} value={t[part].text} onChange={(e) => onText(part, { text: e.target.value })} />
        </label>
      )}
      {part === "email" && (
        <>
          <label>
            Onderwerp
            <input value={t.email.subject} maxLength={150} onChange={(e) => onText("email", { subject: e.target.value })} />
          </label>
          <label>
            Korte regel in de inbox
            <input value={t.email.preview} maxLength={200} onChange={(e) => onText("email", { preview: e.target.value })} />
          </label>
          <label>
            Tekst
            <textarea rows={8} value={t.email.body} onChange={(e) => onText("email", { body: e.target.value })} />
          </label>
          <label>
            Tekst op de knop
            <input value={t.email.cta} maxLength={60} onChange={(e) => onText("email", { cta: e.target.value })} />
          </label>
        </>
      )}
      {part === "copy" && (
        <>
          <label>
            Titel
            <input value={t.copy.title} maxLength={120} onChange={(e) => onText("copy", { title: e.target.value })} />
          </label>
          <label>
            Tekst
            <textarea rows={7} value={t.copy.body} onChange={(e) => onText("copy", { body: e.target.value })} />
          </label>
        </>
      )}
      <div className="mr-editor-row" role="group" aria-label="Stijl van dit onderdeel">
        <span>Stijl</span>
        {ROUTE_STYLES.map((s) => (
          <button key={s.id} type="button" className="mr-chip" aria-pressed={style === s.id} disabled={wait} onClick={() => style !== s.id && onNew(part, s.id)}>
            {s.label}
          </button>
        ))}
      </div>
      {part !== "copy" && (
        <div className="mr-editor-row">
          <span>Foto</span>
          <label className="mr-chip">
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={saving} onChange={(e) => (void upload(e.target.files), (e.target.value = ""))} />
            {saving ? <Loader2 size={14} className="seo-spin" aria-hidden="true" /> : <ImageIcon size={14} aria-hidden="true" />} {photo ? "Andere foto" : "Foto kiezen"}
          </label>
          <button type="button" className="mr-chip" onClick={() => setPicker(true)}>
            Bibliotheek
          </button>
          <LibraryPicker open={picker} max={1} onClose={() => setPicker(false)} onPick={(imgs) => (setPicker(false), imgs[0] && onPhoto(part, imgs[0]))} />
        </div>
      )}
      {error && (
        <p className="cp-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
