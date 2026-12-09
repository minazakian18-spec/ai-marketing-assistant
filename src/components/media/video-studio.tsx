"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Clapperboard, Film, ImageIcon, Loader2, Plus, Repeat2, Type, X } from "lucide-react";
import { LibraryPicker } from "@/components/library/library-picker";
import { mediaIdOf } from "@/lib/media-ref";
import { VIDEO_MODELS, videoInputError, videoModel, type AspectRatio, type VideoInput, type VideoMode } from "@/lib/media-models";
import { credits, mediaApi, newKey, type Estimate, type Job } from "./media-api";
import { EstimateLine, JobCard, ScriptHelper, Segmented, Switch } from "./media-shared";

const MODES: { id: VideoMode; label: string; text: string; Icon: typeof Type }[] = [
  { id: "text-to-video", label: "Tekst naar video", text: "Beschrijf de scène", Icon: Type },
  { id: "image-to-video", label: "Foto naar video", text: "Laat een foto bewegen", Icon: ImageIcon },
  { id: "motion-transfer", label: "Video naar video", text: "Beweging overnemen", Icon: Repeat2 },
];

// Starting points for common uses; they only fill in the form.
const PRESETS: { id: string; label: string; mode: VideoMode; model: string; aspect?: AspectRatio; prompt: string }[] = [
  { id: "product", label: "Productreclame", mode: "image-to-video", model: "kling-2.5-turbo-i2v", prompt: "Langzame camerabeweging rond het product, zacht studiolicht, subtiele reflecties, premium uitstraling, rustige achtergrond." },
  { id: "reel", label: "Reel (9:16)", mode: "text-to-video", model: "seedance-2.0-t2v", aspect: "9:16", prompt: "Staande video voor social media: " },
  { id: "dish", label: "Gerecht in beeld", mode: "image-to-video", model: "hailuo-2.3-i2v", prompt: "Close-up van het gerecht, lichte stoom, de camera schuift langzaam naar voren, warm restaurantlicht." },
  { id: "venue", label: "Sfeer van je zaak", mode: "text-to-video", model: "kling-2.5-turbo-t2v", prompt: "Een gezellige, lichte zaak in de ochtend, mensen aan tafeltjes onscherp op de achtergrond, langzame zijwaartse camerabeweging." },
];

type Ref = { id: string; src: string };
const defaultFor = (mode: VideoMode) => VIDEO_MODELS.find((m) => m.mode === mode)!;

export function VideoStudio({ jobs, onJob, onVoiceOver, blocked }: { jobs: Job[]; onJob: (j: Job) => void; onVoiceOver: (j: Job) => void; blocked: string }) {
  const [mode, setMode] = useState<VideoMode>("text-to-video");
  const [modelId, setModelId] = useState(defaultFor("text-to-video").id);
  const m = videoModel(modelId)!;
  const [prompt, setPrompt] = useState("");
  const [title, setTitle] = useState("");
  const [duration, setDuration] = useState<number>(m.durations[0]);
  const [resolution, setResolution] = useState<string>("720p");
  const [aspect, setAspect] = useState<AspectRatio>("9:16");
  const [audio, setAudio] = useState(false);
  const [negative, setNegative] = useState("");
  const [cfg, setCfg] = useState(0.5);
  const [optimizer, setOptimizer] = useState(true);
  const [image, setImage] = useState<Ref | null>(null);
  const [images, setImages] = useState<Ref[]>([]);
  const [source, setSource] = useState<Ref | null>(null);
  const [picker, setPicker] = useState<null | "image" | "images" | "video">(null);
  const [estimate, setEstimate] = useState<Estimate | null>(null);
  const [estimating, setEstimating] = useState(false);
  const [estimateError, setEstimateError] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const key = useRef<string | null>(null);

  function pickModel(id: string) {
    const next = videoModel(id)!;
    setModelId(id);
    setMode(next.mode);
    if (next.durations.length && !next.durations.includes(duration)) setDuration(next.durations[0]);
    if (next.resolutions && !next.resolutions.includes(resolution)) setResolution(next.resolutions.includes("720p") ? "720p" : next.resolutions[0]);
  }
  function pickMode(next: VideoMode) {
    setMode(next);
    if (videoModel(modelId)?.mode !== next) pickModel(defaultFor(next).id);
  }

  const input = useMemo<VideoInput>(() => {
    const i: VideoInput = { model: m.id, prompt: prompt.trim() };
    if (m.durations.length) i.duration = duration;
    if (m.resolutions) i.resolution = resolution;
    if (m.aspectRatios) i.aspectRatio = aspect;
    if (m.audio) i.audio = audio;
    if (m.cfgScale && cfg !== 0.5) i.cfgScale = cfg;
    if (m.negativePrompt && negative.trim()) i.negativePrompt = negative.trim();
    if (m.promptOptimizer) i.promptOptimizer = optimizer;
    if (m.needsImage && image) i.imageFileId = image.id;
    if (m.needsImages && images.length) i.imageFileIds = images.map((x) => x.id);
    if (m.needsVideo && source) i.videoFileId = source.id;
    return i;
  }, [m, prompt, duration, resolution, aspect, audio, cfg, negative, optimizer, image, images, source]);
  const invalid = videoInputError(input);

  // Estimate (free: the provider's price for these settings), debounced.
  useEffect(() => {
    setEstimateError("");
    if (invalid || blocked) {
      setEstimate(null);
      return;
    }
    let live = true;
    setEstimating(true);
    const t = setTimeout(() => {
      // References do not change the price; the server uses placeholders.
      mediaApi
        .estimate("video", input)
        .then((e) => live && setEstimate(e))
        .catch((e) => live && (setEstimate(null), setEstimateError(e.message)))
        .finally(() => live && setEstimating(false));
    }, 700);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [input, invalid, blocked]);

  async function start() {
    if (invalid || busy) return;
    setBusy(true);
    setError("");
    key.current ||= newKey();
    try {
      const job = await mediaApi.create("video", input, key.current, title.trim() || undefined);
      key.current = null;
      onJob(job);
    } catch (e) {
      // A refused request (credits, limits, settings) gets a new key next time.
      key.current = null;
      setError(e instanceof Error ? e.message : "Starten is niet gelukt.");
    } finally {
      setBusy(false);
    }
  }

  const recent = jobs.filter((j) => j.kind === "video" || j.kind === "merge").slice(0, 4);
  const models = VIDEO_MODELS.filter((x) => x.mode === mode);

  return (
    <div className="mdx-split">
      <section className="mdx-panel" aria-labelledby="mdx-video-title">
        <header className="mdx-panel-head">
          <h2 id="mdx-video-title">Nieuwe video</h2>
          <div className="mdx-presets" aria-label="Snel beginnen">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className="mdx-chip"
                onClick={() => {
                  pickModel(p.model);
                  if (p.aspect) setAspect(p.aspect);
                  setPrompt(p.prompt);
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
        </header>

        <div className="mdx-modes" role="radiogroup" aria-label="Soort video">
          {MODES.map(({ id, label, text, Icon }) => (
            <button key={id} type="button" role="radio" aria-checked={mode === id} className="mdx-mode" onClick={() => pickMode(id)}>
              <Icon size={18} aria-hidden="true" />
              <strong>{label}</strong>
              <small>{text}</small>
            </button>
          ))}
        </div>

        <fieldset className="mdx-field">
          <legend>Model</legend>
          <div className="mdx-models">
            {models.map((x) => (
              <label key={x.id} className={"mdx-model" + (x.id === modelId ? " is-on" : "")}>
                <input type="radio" name="mdx-model" checked={x.id === modelId} onChange={() => pickModel(x.id)} />
                <span>
                  <strong>{x.label}</strong>
                  <small>{x.description}</small>
                  <em>{[x.durations.length ? x.durations.join(" / ") + " sec" : "lengte van je bronvideo (max. 30 sec)", x.resolutions?.join(" / "), x.aspectRatios ? "9:16 · 16:9 · 1:1" : null, x.audio ? "met geluid" : null].filter(Boolean).join(" · ")}</em>
                </span>
              </label>
            ))}
          </div>
          <small className="mdx-hint">Video bewerken en verlengen bieden we nog niet aan: de provider publiceert daarvoor nog geen gecontroleerde instellingen.</small>
        </fieldset>

        {m.needsImage && (
          <div className="mdx-field">
            <span className="mdx-label">Foto</span>
            {image ? (
              <RefTile r={image} onRemove={() => setImage(null)} />
            ) : (
              <button type="button" className="mdx-drop" onClick={() => setPicker("image")}>
                <Plus size={16} aria-hidden="true" /> Kies een foto uit je Bibliotheek
              </button>
            )}
            <small className="mdx-hint">JPG, PNG of WebP, max. 10 MB. Het formaat van de video volgt je foto.</small>
          </div>
        )}
        {m.needsVideo && (
          <div className="mdx-field">
            <span className="mdx-label">Bronvideo (de beweging)</span>
            {source ? (
              <RefTile r={source} video onRemove={() => setSource(null)} />
            ) : (
              <button type="button" className="mdx-drop" onClick={() => setPicker("video")}>
                <Film size={16} aria-hidden="true" /> Kies een MP4-video uit je Bibliotheek
              </button>
            )}
            <small className="mdx-hint">MP4, 4 tot 30 seconden, max. 50 MB. Gebruik alleen beelden waarvan je de rechten hebt.</small>
          </div>
        )}
        {m.needsImages && (
          <div className="mdx-field">
            <span className="mdx-label">Je foto&apos;s (1 tot 8)</span>
            <div className="mdx-refs">
              {images.map((r) => (
                <RefTile key={r.id} r={r} onRemove={() => setImages(images.filter((x) => x.id !== r.id))} />
              ))}
              {images.length < 8 && (
                <button type="button" className="mdx-drop is-square" onClick={() => setPicker("images")} aria-label="Foto's toevoegen">
                  <Plus size={16} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        )}

        <div className="mdx-field">
          <div className="mdx-label-row">
            <label htmlFor="mdx-prompt" className="mdx-label">
              {m.promptRequired ? "Wat gebeurt er in de video?" : "Extra aanwijzingen (optioneel)"}
            </label>
            <ScriptHelper kind="video" seconds={duration || 5} language="nl" onText={setPrompt} disabled={!!blocked} />
          </div>
          <textarea id="mdx-prompt" rows={4} value={prompt} maxLength={2000} onChange={(e) => setPrompt(e.target.value)} placeholder="Bijv. een barista schenkt latte art in een witte kop, warm ochtendlicht, de camera beweegt langzaam naar voren." />
          <small className="mdx-hint mdx-count">{prompt.length} / 2.000 · Engels werkt bij de meeste modellen het best. Geen echte personen of merken van anderen.</small>
        </div>

        <div className="mdx-grid2">
          {m.durations.length > 0 && (
            <div className="mdx-field">
              <span className="mdx-label">Duur</span>
              <Segmented label="Duur" value={String(duration)} options={m.durations.map((d) => ({ value: String(d), label: d + " sec" }))} onChange={(v) => setDuration(Number(v))} />
            </div>
          )}
          {m.resolutions && (
            <div className="mdx-field">
              <span className="mdx-label">Resolutie</span>
              <Segmented label="Resolutie" value={resolution} options={m.resolutions.map((r) => ({ value: r, label: r }))} onChange={setResolution} />
            </div>
          )}
          {m.aspectRatios ? (
            <div className="mdx-field">
              <span className="mdx-label">Formaat</span>
              <Segmented
                label="Formaat"
                value={aspect}
                options={m.aspectRatios.map((a) => ({ value: a, label: <AspectLabel a={a} />, hint: a === "9:16" ? "Reels, stories, TikTok" : a === "16:9" ? "YouTube, website" : "Feed" }))}
                onChange={setAspect}
              />
            </div>
          ) : (
            <div className="mdx-field">
              <span className="mdx-label">Formaat</span>
              <small className="mdx-hint mdx-hint-box">{m.mode === "text-to-video" ? "Dit model heeft geen keuze voor formaat. Kies Seedance 2.0 voor 9:16, 16:9 of 1:1." : "Het formaat volgt je foto of bronvideo."}</small>
            </div>
          )}
        </div>
        {m.audio && (
          <Switch checked={audio} onChange={setAudio} hint="Het model maakt passend geluid bij de beelden. Een voice-over voeg je later toe.">
            Geluid genereren
          </Switch>
        )}

        {(m.cfgScale || m.negativePrompt || m.promptOptimizer) && (
          <details className="mdx-advanced">
            <summary>Geavanceerd</summary>
            {m.promptOptimizer && (
              <Switch checked={optimizer} onChange={setOptimizer} hint="Het model scherpt je beschrijving zelf aan.">
                Beschrijving laten verbeteren
              </Switch>
            )}
            {m.cfgScale && (
              <div className="mdx-field">
                <label htmlFor="mdx-cfg" className="mdx-label">
                  Hoe letterlijk volgt het model je beschrijving? <output>{cfg.toFixed(1)}</output>
                </label>
                <input id="mdx-cfg" type="range" min={0} max={1} step={0.1} value={cfg} onChange={(e) => setCfg(Number(e.target.value))} />
              </div>
            )}
            {m.negativePrompt && (
              <div className="mdx-field">
                <label htmlFor="mdx-neg" className="mdx-label">
                  Niet in beeld
                </label>
                <input id="mdx-neg" type="text" maxLength={500} value={negative} onChange={(e) => setNegative(e.target.value)} placeholder="Bijv. tekst, logo's, onscherpte" />
              </div>
            )}
          </details>
        )}

        <div className="mdx-field">
          <label htmlFor="mdx-title" className="mdx-label">
            Naam in je Bibliotheek (optioneel)
          </label>
          <input id="mdx-title" type="text" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Bijv. Reel lunchkaart maart" />
        </div>

        <footer className="mdx-submit">
          <EstimateLine e={estimate} loading={estimating} error={estimateError} blocked={blocked} />
          {error && (
            <p className="mdx-field-error" role="alert">
              {error}
            </p>
          )}
          <button type="button" className="button primary" disabled={!!invalid || !!blocked || busy || !estimate} onClick={() => void start()} title={blocked || invalid || undefined}>
            {busy ? <Loader2 size={15} className="mdx-spin" aria-hidden="true" /> : <Clapperboard size={15} aria-hidden="true" />}
            {busy ? "Starten…" : estimate ? `Maak video · ${credits(estimate.reserve)}` : "Maak video"}
          </button>
          {invalid && !blocked && <small className="mdx-hint">{invalid}</small>}
        </footer>
      </section>

      <aside className="mdx-side" aria-label="Laatste video's">
        <div className="mdx-side-head">
          <h2>Laatste video&apos;s</h2>
          {recent.length > 0 && <Link href="/media?tab=history">Alles</Link>}
        </div>
        {recent.length ? (
          recent.map((j) => <JobCard key={j.id} job={j} onChange={onJob} onVoiceOver={onVoiceOver} />)
        ) : (
          <div className="mdx-empty">
            <Clapperboard size={22} aria-hidden="true" />
            <p>Je video&apos;s verschijnen hier zodra ze klaar zijn, en staan daarna in je Bibliotheek.</p>
          </div>
        )}
      </aside>

      <LibraryPicker
        open={picker !== null}
        max={picker === "images" ? 8 - images.length : 1}
        accept={picker === "video" ? "video" : "image"}
        onClose={() => setPicker(null)}
        onPick={(refs) => {
          const picked = refs.map((src) => ({ id: mediaIdOf(src) || "", src })).filter((r) => r.id);
          if (picker === "image") setImage(picked[0] || null);
          if (picker === "video") setSource(picked[0] || null);
          if (picker === "images") setImages([...images, ...picked.filter((p) => !images.some((x) => x.id === p.id))].slice(0, 8));
        }}
      />
    </div>
  );
}

function AspectLabel({ a }: { a: AspectRatio }) {
  const [w, h] = a === "9:16" ? [9, 16] : a === "16:9" ? [16, 9] : [12, 12];
  return (
    <span className="mdx-aspect">
      <span style={{ width: w, height: h }} aria-hidden="true" />
      {a}
    </span>
  );
}

function RefTile({ r, video = false, onRemove }: { r: Ref; video?: boolean; onRemove: () => void }) {
  return (
    <span className={"mdx-ref" + (video ? " is-video" : "")}>
      {video ? (
        <video src={r.src + "#t=0.5"} muted playsInline preload="metadata" />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={r.src} alt="" />
      )}
      <button type="button" aria-label="Verwijderen" onClick={onRemove}>
        <X size={12} />
      </button>
    </span>
  );
}
