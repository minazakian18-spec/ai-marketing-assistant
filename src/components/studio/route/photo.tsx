"use client";
import { useEffect, useState } from "react";
import { Camera, Check, ImageIcon, Loader2, Send, Sparkles, Trash2, Undo2 } from "lucide-react";
import { useWorkspace } from "@/components/workspace-provider";
import { LibraryPicker } from "@/components/library/library-picker";
import { generateImage } from "@/lib/api-client";
import { LOCATION_SHOTS } from "@/lib/locations";
import { storedImage, uploadImage } from "@/lib/story-image";
import type { Profile } from "@/lib/types";

// The photo in step 3: take or choose one, pick one from the Bibliotheek or
// let Mafix make one, and change it in plain words. Every change is a new
// picture in the Bibliotheek; the one before it comes back with one tap.

const QUICK = ["Maak het lichter", "Maak de achtergrond rustiger", "Maak de kleuren warmer"];

export function PhotoStep({ photo, onPhoto, onBusy, subject, profile }: { photo: string; onPhoto: (src: string) => void; onBusy: (busy: boolean) => void; subject: string; profile: Profile }) {
  const [busy, setBusy] = useState<"" | "upload" | "make" | "edit">("");
  const [error, setError] = useState("");
  const [picker, setPicker] = useState(false);
  const [wish, setWish] = useState("");
  const [before, setBefore] = useState<{ src: string; wish: string }[]>([]);
  // The photos of the Brand Hub arrive after the rest of the workspace.
  const { imagesPending, needImages } = useWorkspace();
  useEffect(() => {
    if (imagesPending) needImages();
  }, [imagesPending, needImages]);
  const own = imagesPending ? [] : LOCATION_SHOTS.flatMap((s) => (profile.locations?.[s.id] ? [{ id: s.id, label: s.label, src: profile.locations[s.id] }] : []));

  async function run(kind: "upload" | "make" | "edit", work: () => Promise<string>, done?: () => void) {
    if (busy) return;
    setBusy(kind);
    onBusy(true);
    setError("");
    try {
      const src = await work();
      if (kind !== "edit") setBefore([]);
      done?.();
      onPhoto(src);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Dat is niet gelukt. Probeer het opnieuw.");
    } finally {
      setBusy("");
      onBusy(false);
    }
  }
  const choose = (files: FileList | null) => files?.[0] && void run("upload", () => uploadImage(files[0], files[0].name));
  const edit = (w: string) => {
    const text = w.trim();
    if (text.length < 3 || !photo) return;
    void run("edit", () => generateImage({ mode: "edit", brief: text.slice(0, 600), photo, format: "square" }), () => {
      setBefore((b) => [...b, { src: photo, wish: text }]);
      setWish("");
    });
  };
  const undo = () => {
    const last = before.at(-1);
    if (!last) return;
    setBefore((b) => b.slice(0, -1));
    onPhoto(last.src);
  };

  return (
    <div className="mr-photo">
      <label className={"mr-drop" + (photo ? " has-photo" : "")}>
        <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={!!busy} onChange={(e) => (choose(e.target.files), (e.target.value = ""))} />
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- the customer's own photo
          <img src={photo} alt="Gekozen foto" />
        ) : (
          <span className="mr-drop-icon">{busy === "upload" ? <Loader2 size={26} className="seo-spin" aria-hidden="true" /> : <Camera size={26} aria-hidden="true" />}</span>
        )}
        <strong>{busy === "upload" ? "Foto opslaan…" : photo ? "Andere foto kiezen" : "Kies je foto"}</strong>
        {(busy === "edit" || busy === "make") && (
          <span className="mr-drop-busy" role="status">
            <Loader2 size={22} className="seo-spin" aria-hidden="true" /> {busy === "edit" ? "Mafix past je foto aan…" : "Mafix maakt een foto…"}
          </span>
        )}
      </label>

      <div className="mr-photo-from">
        <label className="button secondary mr-camera">
          <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="sr-only" disabled={!!busy} onChange={(e) => (choose(e.target.files), (e.target.value = ""))} />
          <Camera size={15} aria-hidden="true" /> Camera
        </label>
        <button type="button" className="button secondary" disabled={!!busy} onClick={() => setPicker(true)}>
          <ImageIcon size={15} aria-hidden="true" /> Uit Bibliotheek
        </button>
        <button type="button" className="button secondary" disabled={!!busy || subject.trim().length < 5} title={subject.trim().length < 5 ? "Vul eerst in waar het over gaat" : undefined} onClick={() => void run("make", () => generateImage({ mode: "generate", brief: subject.slice(0, 800), format: "square" }))}>
          <Sparkles size={15} aria-hidden="true" /> Laat Mafix een foto maken
        </button>
      </div>
      <LibraryPicker open={picker} max={1} onClose={() => setPicker(false)} onPick={(imgs) => (setPicker(false), imgs[0] && (setBefore([]), onPhoto(imgs[0])))} />

      {!photo && own.length > 0 && (
        <div className="mr-own" role="group" aria-label="Foto's van je zaak">
          {own.slice(0, 6).map((s) => (
            <button key={s.id} type="button" disabled={!!busy} onClick={() => void run("upload", () => storedImage(s.src))}>
              {/* eslint-disable-next-line @next/next/no-img-element -- thumbnail */}
              <img src={s.src} alt={s.label} />
            </button>
          ))}
        </div>
      )}

      {photo && (
        <div className="mr-edit">
          <strong>Foto aanpassen</strong>
          <div className="mr-chips">
            {QUICK.map((q) => (
              <button key={q} type="button" className="mr-chip" disabled={!!busy} onClick={() => edit(q)}>
                {q}
              </button>
            ))}
          </div>
          <form onSubmit={(e) => (e.preventDefault(), edit(wish))}>
            <input value={wish} maxLength={600} disabled={!!busy} onChange={(e) => setWish(e.target.value)} placeholder="Of zeg zelf wat er anders moet" aria-label="Wat moet er anders aan de foto?" />
            <button type="submit" className="button primary" disabled={!!busy || wish.trim().length < 3} aria-label="Foto aanpassen">
              <Send size={15} aria-hidden="true" />
            </button>
          </form>
          {before.length > 0 && (
            <p className="mr-edit-done">
              <Check size={14} aria-hidden="true" /> {before.at(-1)!.wish}
            </p>
          )}
          <div className="mr-edit-more">
            {before.length > 0 && (
              <button type="button" className="mr-link" disabled={!!busy} onClick={undo}>
                <Undo2 size={14} aria-hidden="true" /> Ongedaan maken
              </button>
            )}
            <button type="button" className="mr-link" disabled={!!busy} onClick={() => (setBefore([]), onPhoto(""))}>
              <Trash2 size={14} aria-hidden="true" /> Zonder foto
            </button>
          </div>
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
