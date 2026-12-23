"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, CalendarClock, Camera, Check, FileText, Image as ImageIcon, Loader2, PartyPopper, Send, Sparkles, Store, Wrench } from "lucide-react";
import { fromPageStart, panelMarks, useSteps } from "@/components/mobile/use-panel";
import { useWorkspace } from "@/components/workspace-provider";
import { BrandIcon } from "@/components/brand-icon";
import { isBrowserDemo } from "@/lib/demo";
import { readImages } from "@/lib/local-images";
import { mediaRef } from "@/lib/media-ref";
import type { Post } from "@/lib/types";
import { POST_GOALS, PHOTO_TIPS, brandReady, emptyWizard, goalById, missingDetails, wizardTitle, type Platform, type PostGoal, type PostVariant, type WizardData } from "@/lib/post-wizard";
import { PublishButton, usePublishCapability } from "@/components/instagram/publish";
import { BrandOnboarding } from "./brand-onboarding";
import { FacebookPreview, InstagramPreview, StoryPreview } from "./previews";
import { LibraryPicker } from "@/components/library/library-picker";
import { LOCATION_SHOTS } from "@/lib/locations";

// Social > Maken: a post in four steps (goal, photo, details, text and check).
// Every change is saved as a draft on the post (post.wizard), so the owner
// can stop and continue later. Publishing reuses the existing Instagram /
// Facebook publish flow; planning sets the post to "scheduled".
const STEPS = ["Doel", "Foto", "Details", "Tekst en controle"];
const STEP_LEAD = [
  "Waar gaat je post over?",
  "Een eigen foto werkt het best. Tik hieronder om er een te kiezen.",
  "Vul in wat Mafix moet weten. De rest schrijft Mafix zelf.",
  "Kies de tekst die je het mooist vindt, pas hem aan en plaats of plan hem.",
];
const GOAL_ICON: Record<PostGoal, typeof Store> = { product: Store, promo: Sparkles, event: PartyPopper, mood: ImageIcon, behind: Wrench };
const SAVE_MS = 800;

function demoVariants(goal: PostGoal, details: Record<string, string>, name: string): PostVariant[] {
  const what = details.what || goalById(goal)?.label || "iets nieuws";
  return [
    { caption: `Nieuw bij ${name || "ons"}: ${what}.\n\nKom het proeven en laat ons weten wat je ervan vindt.`, hashtags: "#nieuw #lokaal #proeven #genieten" },
    { caption: `We zijn er trots op: ${what}.\n\nGemaakt met liefde, voor jou. Tot snel!`, hashtags: "#gemaaktmetliefde #lokaal #favoriet" },
    { caption: `Raad eens wat er nieuw is? 👀 ${what}!\n\nTag iemand met wie je dit komt delen.`, hashtags: "#tagjevriend #nieuw #smullen #lokaal" },
  ];
}

export function PostWizard({ postId }: { postId?: string | null }) {
  const { data, save, ready } = useWorkspace();
  const demo = isBrowserDemo();
  const capability = usePublishCapability();
  const [showOnboarding, setShowOnboarding] = useState<boolean | null>(null);
  const existing = useMemo(() => (postId ? (data.posts || []).find((p) => p.id === postId) : undefined), [data.posts, postId]);
  const [id, setId] = useState<string>(() => existing?.id || "");
  const [w, setW] = useState<WizardData>(() => existing?.wizard || emptyWizard());
  const [photo, setPhoto] = useState<string>(existing?.media?.[0] || "");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [editText, setEditText] = useState("");
  const [edits, setEdits] = useState<string[]>([]);
  const [photoHistory, setPhotoHistory] = useState<string[]>([]);
  const locationPhotos = LOCATION_SHOTS.flatMap((s) => {
    const src = (data.profile.locations as Record<string, string> | undefined)?.[s.id];
    return src ? [{ id: s.id, label: s.label, src }] : [];
  });
  const [step, setStep] = useState<number>(existing?.wizard?.step || 1);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<"idle" | "saving" | "saved">("idle");
  const [done, setDone] = useState<"" | "draft" | "scheduled" | "publish">("");
  const timer = useRef<number | undefined>(undefined);
  const latest = useRef({ data, w, photo, id, step });
  latest.current = { data, w, photo, id, step };

  useEffect(() => {
    if (ready && showOnboarding === null) setShowOnboarding(!brandReady(data.profile));
  }, [ready, data.profile, showOnboarding]);

  // The post record for the current state (draft until the last step).
  const toPost = useCallback((status: Post["status"], wiz: WizardData, media: string, postIdValue: string, date?: string): Post => {
    const now = new Date().toISOString();
    const prev = (latest.current.data.posts || []).find((p) => p.id === postIdValue);
    return {
      ...(prev || {}),
      id: postIdValue,
      prompt: wizardTitle(wiz),
      title: wizardTitle(wiz),
      caption: wiz.finalCaption,
      hashtags: wiz.finalHashtags,
      status,
      // One shared text and photo; per platform a Post or a Story.
      contentType: wiz.platforms.length && wiz.platforms.every((pl) => wiz.formats?.[pl] === "Story") ? "Story" : "Post",
      formats: wiz.platforms.some((pl) => wiz.formats?.[pl] === "Story") ? Object.fromEntries(wiz.platforms.map((pl) => [pl, wiz.formats?.[pl] || "Post"])) : undefined,
      source: "manual",
      media: media ? [media] : [],
      platforms: wiz.platforms,
      date: date || prev?.date || now,
      createdAt: prev?.createdAt || now,
      updatedAt: now,
      variant: wiz.chosenVariant ?? 0,
      wizard: { ...wiz, updatedAt: now },
    } as Post;
  }, []);

  const persist = useCallback(
    async (status: Post["status"] = "draft", date?: string) => {
      const { data: ws, w: wiz, photo: media, step: s } = latest.current;
      let postIdValue = latest.current.id;
      if (!postIdValue) {
        postIdValue = crypto.randomUUID();
        setId(postIdValue);
        latest.current.id = postIdValue;
      }
      const post = toPost(status, { ...wiz, step: s }, media, postIdValue, date);
      const others = (ws.posts || []).filter((p) => p.id !== postIdValue);
      setSaved("saving");
      const ok = await save({ ...ws, posts: [post, ...others] }, status === "draft" ? "Concept opgeslagen" : status === "scheduled" ? "Post ingepland" : "Post klaar om te plaatsen");
      setSaved(ok ? "saved" : "idle");
      return ok;
    },
    [save, toPost],
  );

  // Autosave a draft shortly after every change (only once there is a goal).
  const touch = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      if (latest.current.w.goal && !done) void persist("draft");
    }, SAVE_MS);
  }, [persist, done]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const update = (patch: Partial<WizardData>) => {
    setW((cur) => ({ ...cur, ...patch }));
    touch();
  };

  // After a choice (goal, photo) the next step opens by itself, after a short
  // pause so the customer sees the choice being selected.
  function advance(next: number) {
    window.setTimeout(() => {
      setError("");
      setStep(next);
      setW((cur) => ({ ...cur, step: Math.max(cur.step, next) }));
      touch();
      window.scrollTo({ top: 0, behavior: "smooth" });
    }, 250);
  }

  // Phone: Back goes one step back, not out of the wizard.
  useSteps(step, (to) => (busy ? false : go(to)), !done && !showOnboarding);

  function go(next: number) {
    setError("");
    if (next > step) {
      if (step === 1 && !w.goal) return setError("Kies eerst waar je post over gaat.");
      if (step === 3) {
        const missing = missingDetails(w.goal, w.details);
        if (missing.length) return setError("Vul nog in: " + missing.map((m) => m.replace(/[?]$/, "")).join(", "));
      }
    }
    setStep(next);
    setW((cur) => ({ ...cur, step: Math.max(cur.step, next) }));
    touch();
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (next === 4 && !w.variants.length) void generate();
  }

  async function onPhoto(files: File[]) {
    const file = files[0];
    if (!file) return;
    setBusy("photo");
    setError("");
    try {
      if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 8 * 1024 * 1024) throw new Error("Gebruik een JPG, PNG of WebP van maximaal 8 MB.");
      let ref = "";
      if (demo) ref = (await readImages([file]))[0];
      else {
        const form = new FormData();
        form.append("files", file);
        form.append("kind", "image");
        const r = await fetch("/api/library/files", { method: "POST", body: form });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || "De foto kon niet worden opgeslagen.");
        ref = mediaRef((d.ids as string[])[0]);
      }
      setPhoto(ref);
      touch();
    } catch (e) {
      setError(e instanceof Error ? e.message : "De foto kon niet worden toegevoegd.");
    } finally {
      setBusy("");
    }
  }

  // Photo edits by instruction ("maak het lichter"), via the existing AI image
  // edit (metered as image_edit). Every result goes to the Bibliotheek; the
  // previous photo stays available through "Ongedaan maken".
  async function editPhoto(instruction: string) {
    const brief = instruction.trim();
    if (!photo || brief.length < 3 || busy) return;
    setError("");
    if (demo) return setError("Foto's bewerken met AI werkt alleen met een echt account.");
    setBusy("edit");
    try {
      const r = await fetch("/api/generate/image", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ mode: "edit", brief, photo, format: "square" }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.image) throw new Error(d.error || "Mafix kon de foto nu niet aanpassen. Probeer het opnieuw.");
      setPhotoHistory((h) => [...h, photo]);
      setEdits((e) => [...e, brief]);
      setPhoto(d.image);
      setEditText("");
      touch();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Mafix kon de foto nu niet aanpassen.");
    } finally {
      setBusy("");
    }
  }

  function undoEdit() {
    const prev = photoHistory[photoHistory.length - 1];
    if (!prev) return;
    setPhoto(prev);
    setPhotoHistory((h) => h.slice(0, -1));
    setEdits((e) => e.slice(0, -1));
    touch();
  }

  async function generate() {
    if (!w.goal) return;
    setBusy("ai");
    setError("");
    try {
      let variants: PostVariant[];
      if (demo) variants = demoVariants(w.goal, w.details, data.profile.name);
      else {
        const r = await fetch("/api/generate/post-variants", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
          body: JSON.stringify({ goal: w.goal, details: w.details }),
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || "Mafix kon nu geen tekst maken. Probeer het opnieuw.");
        variants = d.variants;
      }
      // Keep earlier variants too (all are stored for later learning).
      const all = [...w.variants, ...variants];
      const first = w.variants.length;
      update({ variants: all, chosenVariant: first, finalCaption: all[first].caption, finalHashtags: all[first].hashtags });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Mafix kon nu geen tekst maken.");
    } finally {
      setBusy("");
    }
  }

  function choose(i: number) {
    update({ chosenVariant: i, finalCaption: w.variants[i].caption, finalHashtags: w.variants[i].hashtags });
  }

  async function finish(kind: "draft" | "scheduled" | "publish") {
    setError("");
    if (!w.finalCaption.trim()) return setError("Kies of schrijf eerst een tekst.");
    if (!w.platforms.length) return setError("Kies minstens één kanaal.");
    if (kind !== "draft" && !photo) return setError("Voeg eerst een foto toe (stap 2). Instagram plaatst geen posts zonder beeld.");
    if (kind === "scheduled") {
      if (!w.scheduledAt) return setError("Kies een datum en tijd.");
      if (new Date(w.scheduledAt).getTime() < Date.now()) return setError("Kies een moment in de toekomst.");
    }
    window.clearTimeout(timer.current);
    setBusy(kind);
    const ok = await persist(kind === "draft" ? "draft" : kind === "scheduled" ? "scheduled" : "approved", kind === "scheduled" ? new Date(w.scheduledAt!).toISOString() : undefined);
    setBusy("");
    if (ok) setDone(kind);
    else setError("Opslaan is niet gelukt. Probeer het opnieuw.");
  }

  if (!ready || showOnboarding === null) return <p className="pw-loading">Laden…</p>;
  if (showOnboarding) return <BrandOnboarding onDone={() => setShowOnboarding(false)} />;

  const goal = goalById(w.goal);
  const savedPost = id ? (data.posts || []).find((p) => p.id === id) : undefined;

  if (done)
    return (
      <section className="pw pw-done">
        <span className="pw-done-icon" aria-hidden="true">
          <Check size={28} />
        </span>
        <h1>{done === "draft" ? "Opgeslagen als concept" : done === "scheduled" ? "Ingepland" : "Klaar om te plaatsen"}</h1>
        <p className="pw-lead">
          {done === "draft"
            ? "Je vindt het concept terug in Content Studio. Je kunt later verder."
            : done === "scheduled"
              ? `Je post staat in de kalender op ${new Date(w.scheduledAt!).toLocaleString("nl-NL", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}.`
              : "Kies hieronder waar je hem plaatst en bevestig."}
        </p>
        {done === "publish" && savedPost && <PublishButton post={savedPost} capability={capability} />}
        <div className="pw-done-links">
          <Link href="/studio?tab=alles" className="pw-back">
            Naar Alle content
          </Link>
          <button
            type="button"
            className="pw-next"
            onClick={() =>
              fromPageStart(() => {
                setDone("");
                setId("");
                setPhoto("");
                setW(emptyWizard());
                setStep(1);
                window.history.replaceState(panelMarks(), "", "/studio/maken");
              })
            }
          >
            Nieuwe post maken
          </button>
        </div>
      </section>
    );

  return (
    <section className="pw" aria-labelledby="pw-title">
      <div className="pw-top">
        <div className="pw-progress" role="progressbar" aria-valuemin={1} aria-valuemax={4} aria-valuenow={step} aria-label={`Stap ${step} van 4`}>
          <i style={{ width: (step / 4) * 100 + "%" }} />
        </div>
        <p className="pw-stepnr">
          Stap {step} van 4 · {STEPS[step - 1]}
          <span className="pw-saved" aria-live="polite">
            {saved === "saving" ? "Opslaan…" : saved === "saved" ? "Concept opgeslagen" : ""}
          </span>
        </p>
      </div>
      <h1 id="pw-title">{step === 1 ? "Wat wil je laten zien?" : step === 2 ? "Kies een foto" : step === 3 ? goal?.label || "Details" : "Je post"}</h1>
      <p className="pw-lead">{STEP_LEAD[step - 1]}</p>

      {step === 1 && (
        <div className="pw-choices" role="radiogroup" aria-label="Doel van je post">
          {POST_GOALS.map((g) => {
            const Icon = GOAL_ICON[g.id];
            return (
              <button key={g.id} type="button" role="radio" aria-checked={w.goal === g.id} className="pw-card" onClick={() => {
                  update({ goal: g.id, details: w.goal === g.id ? w.details : {} });
                  advance(2);
                }}>
                <Icon size={22} aria-hidden="true" />
                <strong>{g.label}</strong>
                <span>{g.hint}</span>
              </button>
            );
          })}
        </div>
      )}

      {step === 2 && (
        <div className="pw-photo">
          <label className={"pw-drop" + (photo ? " has-photo" : "")}>
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => void onPhoto(Array.from(e.target.files || []))} />
            {/* eslint-disable-next-line @next/next/no-img-element -- preview of the chosen photo */}
            {photo ? <img src={photo} alt="Gekozen foto" /> : busy === "photo" ? <Loader2 size={28} className="pw-spin" aria-hidden="true" /> : <Camera size={30} aria-hidden="true" />}
            <span>{busy === "photo" ? "Foto opslaan…" : photo ? "Andere foto kiezen" : "Foto maken of kiezen"}</span>
          </label>
          <label className="pw-secondary mb-only pw-camera">
            <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="sr-only" disabled={busy === "photo"} onChange={(e) => void onPhoto(Array.from(e.target.files || []))} />
            <Camera size={18} aria-hidden="true" /> Camera openen
          </label>
          {photo && (
            <section className="pw-edit" aria-labelledby="pw-edit-title">
              <h2 id="pw-edit-title">
                <Sparkles size={16} aria-hidden="true" /> Foto aanpassen
              </h2>
              <p className="pw-edit-lead">Zeg wat er anders moet. Mafix past je foto aan.</p>
              {edits.length > 0 && (
                <ul className="pw-edit-log" aria-label="Gedane aanpassingen">
                  {edits.map((e, i) => (
                    <li key={i}>
                      <Check size={14} aria-hidden="true" /> {e}
                    </li>
                  ))}
                </ul>
              )}
              <div className="pw-chips">
                {["Maak de foto aantrekkelijker", "Fix het licht", "Maak de achtergrond rustiger", "Maak de kleuren warmer"].map((c) => (
                  <button key={c} type="button" className="pw-chip" disabled={!!busy} onClick={() => void editPhoto(c)}>
                    {c}
                  </button>
                ))}
              </div>
              <form
                className="pw-edit-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void editPhoto(editText);
                }}
              >
                <input value={editText} onChange={(e) => setEditText(e.target.value)} placeholder="Bijv. zet er een glas wijn naast" aria-label="Wat moet er anders aan de foto?" maxLength={600} disabled={busy === "edit"} />
                <button type="submit" className="pw-next" disabled={!!busy || editText.trim().length < 3}>
                  {busy === "edit" ? <Loader2 size={18} className="pw-spin" aria-hidden="true" /> : <Send size={18} aria-hidden="true" />}
                  <span className="sr-only">Aanpassen</span>
                </button>
              </form>
              {busy === "edit" && (
                <p className="pw-edit-status" role="status">
                  Mafix past je foto aan. Dit duurt ongeveer een halve minuut…
                </p>
              )}
              {photoHistory.length > 0 && busy !== "edit" && (
                <button type="button" className="pw-link" onClick={undoEdit}>
                  <ArrowLeft size={15} aria-hidden="true" /> Ongedaan maken
                </button>
              )}
            </section>
          )}
          <section className="pw-lib" aria-labelledby="pw-lib-title">
            <h2 id="pw-lib-title">Uit je bibliotheek</h2>
            {locationPhotos.length > 0 ? (
              <div className="pw-lib-grid">
                {locationPhotos.map((s) => (
                  <button key={s.id} type="button" className={"pw-lib-item" + (photo === s.src ? " is-on" : "")} aria-pressed={photo === s.src} onClick={() => {
                      setPhoto(s.src);
                    }}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- library thumbnail */}
                    <img src={s.src} alt="" />
                    <span>{s.label}</span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="pw-lib-empty">
                Nog geen foto&apos;s van je zaak. <Link href="/brand-hub">Maak ze in Brand Hub bij Locatie</Link>, dan staan ze hier klaar.
              </p>
            )}
            <button type="button" className="pw-lib-more" onClick={() => setPickerOpen(true)}>
              <ImageIcon size={18} aria-hidden="true" /> Andere foto uit Bibliotheek
            </button>
            <LibraryPicker open={pickerOpen} max={1} onClose={() => setPickerOpen(false)} onPick={(imgs) => {
                setPickerOpen(false);
                if (imgs[0]) {
                  setPhoto(imgs[0]);
                }
              }} />
          </section>
          <ul className="pw-tips" aria-label="Tips voor een goede foto">
            {PHOTO_TIPS.map((t) => (
              <li key={t}>
                <Check size={16} aria-hidden="true" /> {t}
              </li>
            ))}
          </ul>
        </div>
      )}

      {step === 3 && goal && (
        <div className="pw-form">
          {goal.fields.map((f) => (
            <label key={f.id} className="pw-field">
              {f.label}
              {f.required && <span className="pw-req"> *</span>}
              {f.type === "textarea" ? (
                <textarea rows={3} value={w.details[f.id] || ""} placeholder={f.placeholder} onChange={(e) => update({ details: { ...w.details, [f.id]: e.target.value } })} />
              ) : (
                <input type={f.type || "text"} value={w.details[f.id] || ""} placeholder={f.placeholder} onChange={(e) => update({ details: { ...w.details, [f.id]: e.target.value } })} />
              )}
            </label>
          ))}
        </div>
      )}

      {step === 4 && (
        <div className="pw-final">
          {busy === "ai" && !w.variants.length ? (
            <p className="pw-generating">
              <Loader2 size={18} className="pw-spin" aria-hidden="true" /> Mafix schrijft drie teksten…
            </p>
          ) : (
            <>
              <div className="pw-variants" role="radiogroup" aria-label="Kies een tekst">
                {w.variants.map((v, i) => (
                  <button key={i} type="button" role="radio" aria-checked={w.chosenVariant === i} className="pw-variant" onClick={() => choose(i)}>
                    <span className="pw-variant-head">Tekst {i + 1}</span>
                    <span className="pw-variant-text">{v.caption}</span>
                  </button>
                ))}
              </div>
              <button type="button" className="pw-link" disabled={busy === "ai"} onClick={() => void generate()}>
                {busy === "ai" ? <Loader2 size={15} className="pw-spin" aria-hidden="true" /> : <Sparkles size={15} aria-hidden="true" />} Nieuwe teksten maken
              </button>
              {w.chosenVariant != null && (
                <>
                  <label className="pw-field">
                    Je tekst (pas gerust aan)
                    <textarea rows={6} value={w.finalCaption} onChange={(e) => update({ finalCaption: e.target.value })} />
                  </label>
                  <label className="pw-field">
                    Hashtags
                    <input value={w.finalHashtags} onChange={(e) => update({ finalHashtags: e.target.value })} />
                  </label>

                  <fieldset className="pw-platforms">
                    <legend>Plaatsen op</legend>
                    {(["instagram", "facebook"] as Platform[]).map((pl) => {
                      const on = w.platforms.includes(pl);
                      return (
                        <button key={pl} type="button" aria-pressed={on} className="pw-chip" onClick={() => update({ platforms: on ? w.platforms.filter((x) => x !== pl) : [...w.platforms, pl] })}>
                          <BrandIcon brand={pl} size={16} />
                          {pl === "instagram" ? "Instagram" : "Facebook"}
                        </button>
                      );
                    })}
                  </fieldset>

                  {w.platforms.length > 0 && (
                    <fieldset className="pw-formats">
                      <legend>Soort bericht</legend>
                      {w.platforms.map((pl) => {
                        const label = pl === "instagram" ? "Instagram" : "Facebook";
                        const current = w.formats?.[pl] || "Post";
                        return (
                          <div key={pl} className="pw-format-row" role="radiogroup" aria-label={"Soort bericht op " + label}>
                            <span className="pw-format-name">
                              <BrandIcon brand={pl} size={14} />
                              {label}
                            </span>
                            {(["Post", "Story"] as const).map((f) => (
                              <button key={f} type="button" role="radio" aria-checked={current === f} className="pw-chip" onClick={() => update({ formats: { ...w.formats, [pl]: f } })}>
                                {f === "Post" ? "Post" : "Story"}
                              </button>
                            ))}
                          </div>
                        );
                      })}
                      {w.platforms.some((pl) => w.formats?.[pl] === "Story") && <p className="pw-format-hint">Een story is staand (9:16), heeft precies één foto en is 24 uur zichtbaar. De tekst komt niet in de story; zet belangrijke informatie in de foto zelf.</p>}
                    </fieldset>
                  )}

                  <div className="pw-previews">
                    {w.platforms.map((pl) =>
                      w.formats?.[pl] === "Story" ? (
                        <StoryPreview key={pl} platform={pl} name={data.profile.name} photo={photo} />
                      ) : pl === "instagram" ? (
                        <InstagramPreview key={pl} name={data.profile.name} photo={photo} caption={w.finalCaption} hashtags={w.finalHashtags} />
                      ) : (
                        <FacebookPreview key={pl} name={data.profile.name} photo={photo} caption={w.finalCaption} hashtags={w.finalHashtags} />
                      ),
                    )}
                  </div>

                  <div className="pw-actions">
                    <button type="button" className="pw-next" disabled={!!busy} onClick={() => void finish("publish")}>
                      <Send size={18} aria-hidden="true" /> Nu plaatsen
                    </button>
                    <div className="pw-schedule">
                      <label className="pw-field">
                        Of plan in op
                        <input type="datetime-local" value={w.scheduledAt || ""} onChange={(e) => update({ scheduledAt: e.target.value })} />
                      </label>
                      <button type="button" className="pw-secondary" disabled={!!busy} onClick={() => void finish("scheduled")}>
                        <CalendarClock size={18} aria-hidden="true" /> Inplannen
                      </button>
                    </div>
                    <button type="button" className="pw-link" disabled={!!busy} onClick={() => void finish("draft")}>
                      <FileText size={15} aria-hidden="true" /> Opslaan als concept
                    </button>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      )}

      {error && (
        <p className="pw-error" role="alert">
          {error}
        </p>
      )}

      <div className="pw-nav">
        {step > 1 ? (
          <button type="button" className="pw-back" onClick={() => go(step - 1)}>
            <ArrowLeft size={18} aria-hidden="true" /> Terug
          </button>
        ) : (
          <span />
        )}
        {step < 4 && (
          <button type="button" className="pw-next" onClick={() => go(step + 1)}>
            {step === 2 && !photo ? "Zonder foto verder" : "Volgende"} <ArrowRight size={18} aria-hidden="true" />
          </button>
        )}
      </div>
    </section>
  );
}
