"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Clapperboard, Film, ImageIcon, Loader2, Megaphone, Plus, Repeat2, Smartphone, Type, X } from "lucide-react";
import { LibraryPicker } from "@/components/library/library-picker";
import { ConfirmDialog } from "@/components/account/confirm-dialog";
import { Mavi } from "@/components/mavi";
import { mediaIdOf } from "@/lib/media-ref";
import { CAMERA_LABELS, VIDEO_MODELS, videoInputError, videoModel, type AspectRatio, type VideoInput } from "@/lib/media-models";
import { credits, mediaApi, MediaError, newKey, type Estimate, type Job } from "./media-api";
import { EstimateLine, JobCard, ScriptHelper, Segmented, Switch } from "./media-shared";

// The workflows of Video Studio. Each one only chooses which documented
// models and settings are shown; nothing here talks to the provider. What is
// not built and tested yet says so ("binnenkort") instead of pretending.
type FlowId = "generator" | "image" | "reels" | "commercial" | "cinema" | "editor";
const WORKFLOWS: { id: FlowId; label: string; text: string; Icon: typeof Type; models: string[]; aspect?: AspectRatio; soon?: string }[] = [
  { id: "generator", label: "AI Video Generator", text: "Video vanuit een beschrijving", Icon: Type, models: ["kling-2.5-turbo-t2v", "hailuo-2.3-t2v", "seedance-2.0-t2v"] },
  { id: "image", label: "Image to Video", text: "Laat een foto bewegen", Icon: ImageIcon, models: ["kling-2.5-turbo-i2v", "hailuo-2.3-i2v"] },
  { id: "reels", label: "Social Media Reels", text: "Staand 9:16 voor Reels en Stories", Icon: Smartphone, models: ["seedance-2.0-t2v", "cinema-studio-4"], aspect: "9:16" },
  { id: "commercial", label: "AI Commercials", text: "Van korte brief naar reclamevideo", Icon: Megaphone, models: ["kling-2.5-turbo-t2v", "seedance-2.0-t2v", "cinema-studio-4"] },
  { id: "cinema", label: "Cinema Studio", text: "Filmische shots met camerabeweging", Icon: Clapperboard, models: ["cinema-studio-4"] },
  {
    id: "editor",
    label: "AI Video Editor",
    text: "Beweging overnemen; bewerken binnenkort",
    Icon: Repeat2,
    models: ["genjutsu-motion-transfer"],
    soon: "Video's bewerken en verlengen komt binnenkort. Nu al beschikbaar: de beweging uit een video overnemen op je eigen foto's.",
  },
];

type Ref = { id: string; src: string };

export function VideoStudio({ jobs, onJob, onVoiceOver, blocked }: { jobs: Job[]; onJob: (j: Job) => void; onVoiceOver?: (j: Job) => void; blocked: string }) {
  const [flow, setFlow] = useState<FlowId>("generator");
  const flowDef = WORKFLOWS.find((f) => f.id === flow)!;
  const [modelId, setModelId] = useState(WORKFLOWS[0].models[0]);
  const [camera, setCamera] = useState("");
  const [lens, setLens] = useState("");
  const [pacing, setPacing] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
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
    if (next.durations.length && !next.durations.includes(duration)) setDuration(next.durations[0]);
    if (next.resolutions && !next.resolutions.includes(resolution)) setResolution(next.resolutions.includes("720p") ? "720p" : next.resolutions[0]);
  }
  function pickFlow(id: FlowId) {
    const f = WORKFLOWS.find((x) => x.id === id)!;
    setFlow(id);
    if (!f.models.includes(modelId)) pickModel(f.models[0]);
    if (f.aspect) setAspect(f.aspect);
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
    if (m.camera && camera) i.cameraMovement = camera;
    if (m.camera && lens) i.cameraLens = lens;
    if (m.camera && pacing) i.pacing = pacing;
    return i;
  }, [m, prompt, duration, resolution, aspect, audio, cfg, negative, optimizer, image, images, source, camera, lens, pacing]);
  const invalid = videoInputError(input);
  const [quoteRefresh, refreshQuote] = useState(0);

  // Estimate (free: the provider's price for these settings), debounced.
  useEffect(() => {
    setEstimateError("");
    setEstimate(null);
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
  }, [input, invalid, blocked, quoteRefresh]);

  async function start() {
    if (invalid || busy || estimating || !estimate?.quote) return;
    setBusy(true);
    setError("");
    key.current ||= newKey();
    try {
      const job = await mediaApi.create("video", input, key.current, title.trim() || undefined, estimate.quote);
      key.current = null;
      onJob(job);
    } catch (e) {
      if (e instanceof MediaError && e.status > 0 && e.status < 500) key.current = null;
      if (e instanceof MediaError && e.status === 409) refreshQuote((n) => n + 1);
      setError(e instanceof Error ? e.message : "Starten is niet gelukt.");
    } finally {
      setBusy(false);
    }
  }

  const recent = jobs.filter((j) => j.kind === "video" || j.kind === "merge").slice(0, 4);
  const models = flowDef.models.map((id) => VIDEO_MODELS.find((x) => x.id === id)).filter((x): x is (typeof VIDEO_MODELS)[number] => !!x);

  return (
    <div className="mdx-split">
      <section className="mdx-panel" aria-labelledby="mdx-video-title">
        <header className="mdx-panel-head">
          <h2 id="mdx-video-title">Nieuwe video</h2>
        </header>

        <div className="mdx-modes mdx-flows" role="radiogroup" aria-label="Workflow">
          {WORKFLOWS.map(({ id, label, text, Icon }) => (
            <button key={id} type="button" role="radio" aria-checked={flow === id} className="mdx-mode" onClick={() => pickFlow(id)}>
              <Icon size={18} aria-hidden="true" />
              <strong>{label}</strong>
              <small>{text}</small>
            </button>
          ))}
        </div>
        {flowDef.soon && <p className="mdx-hint mdx-hint-box">{flowDef.soon}</p>}

        {flow === "commercial" && <CommercialBrief seconds={duration || 5} disabled={!!blocked} onPrompt={setPrompt} />}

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
                options={(flowDef.aspect ? [flowDef.aspect] : m.aspectRatios).map((a) => ({ value: a, label: <AspectLabel a={a} />, hint: a === "9:16" ? "Reels, stories, TikTok" : a === "16:9" ? "YouTube, website" : "Feed" }))}
                onChange={setAspect}
              />
            </div>
          ) : (
            <div className="mdx-field">
              <span className="mdx-label">Formaat</span>
              <small className="mdx-hint mdx-hint-box">{m.mode === "text-to-video" ? "Dit model heeft geen keuze voor formaat. Kies Seedance 2.0 of Cinema Studio voor 9:16, 16:9 of 1:1." : "Het formaat volgt je foto of bronvideo."}</small>
            </div>
          )}
        </div>
        {m.camera && (
          <div className="mdx-grid2">
            <div className="mdx-field">
              <label htmlFor="mdx-camera" className="mdx-label">
                Camerabeweging
              </label>
              <select id="mdx-camera" value={camera} onChange={(e) => setCamera(e.target.value)}>
                <option value="">Laat het model kiezen</option>
                {m.camera.movements.map((c) => (
                  <option key={c} value={c}>
                    {CAMERA_LABELS[c] || c}
                  </option>
                ))}
              </select>
            </div>
            <div className="mdx-field">
              <label htmlFor="mdx-lens" className="mdx-label">
                Lens
              </label>
              <select id="mdx-lens" value={lens} onChange={(e) => setLens(e.target.value)}>
                <option value="">Laat het model kiezen</option>
                {m.camera.lenses.map((c) => (
                  <option key={c} value={c}>
                    {CAMERA_LABELS[c] || c}
                  </option>
                ))}
              </select>
            </div>
            <div className="mdx-field">
              <label htmlFor="mdx-pacing" className="mdx-label">
                Tempo
              </label>
              <select id="mdx-pacing" value={pacing} onChange={(e) => setPacing(e.target.value)}>
                <option value="">Laat het model kiezen</option>
                {m.camera.pacing.map((c) => (
                  <option key={c} value={c}>
                    {CAMERA_LABELS[c] || c}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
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
          <button type="button" className="button primary" disabled={!!invalid || !!blocked || busy || estimating || !estimate?.quote} onClick={() => setConfirmOpen(true)} title={blocked || invalid || undefined}>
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

      {/* A paid generation always needs an explicit confirmation with the credits. */}
      <ConfirmDialog
        open={confirmOpen && !!estimate}
        onClose={() => setConfirmOpen(false)}
        title={"Video maken voor " + (estimate ? credits(estimate.reserve) : "") + "?"}
        confirmLabel="Ja, maak de video"
        onConfirm={() => {
          setConfirmOpen(false);
          void start();
        }}
      >
        {estimate
          ? `${m.label}${m.durations.length ? ", " + duration + " seconden" : ""}${m.resolutions ? ", " + resolution : ""}. Mavix reserveert ${credits(estimate.reserve)} en rekent na afloop af. Bij een onzekere uitkomst blijft de reservering staan terwijl Mavix de kosten controleert.`
          : ""}
      </ConfirmDialog>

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

/**
 * AI Commercials: a short guided brief becomes a video prompt (one metered
 * AI text, no media credits). The owner edits the prompt before anything paid
 * is generated.
 */
function CommercialBrief({ seconds, disabled, onPrompt }: { seconds: number; disabled: boolean; onPrompt: (p: string) => void }) {
  const [f, setF] = useState({ product: "", audience: "", message: "", style: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const ready = f.product.trim().length >= 2 && f.message.trim().length >= 3;
  async function write() {
    setBusy(true);
    setError("");
    try {
      const brief = [
        "Reclamevideo van " + seconds + " seconden.",
        "Product of dienst: " + f.product.trim() + ".",
        f.audience.trim() && "Doelgroep: " + f.audience.trim() + ".",
        "Kernboodschap: " + f.message.trim() + ".",
        f.style.trim() && "Stijl: " + f.style.trim() + ".",
        "Beschrijf de beelden, camera en sfeer; geen tekst in beeld, geen echte personen of merken van anderen, geen prijzen of beloftes.",
      ]
        .filter(Boolean)
        .join(" ");
      onPrompt(await mediaApi.script("video", brief.slice(0, 1000), seconds, "nl", newKey()));
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Schrijven is niet gelukt.");
    } finally {
      setBusy(false);
    }
  }
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <fieldset className="mdx-field mdx-brief">
      <legend>Korte brief</legend>
      <div className="mdx-grid2">
        <label className="mdx-field">
          <span className="mdx-label">Product of dienst</span>
          <input type="text" maxLength={120} value={f.product} onChange={set("product")} placeholder="Bijv. onze nieuwe lunchkaart" />
        </label>
        <label className="mdx-field">
          <span className="mdx-label">Doelgroep (optioneel)</span>
          <input type="text" maxLength={120} value={f.audience} onChange={set("audience")} placeholder="Bijv. kantoormensen in de buurt" />
        </label>
        <label className="mdx-field">
          <span className="mdx-label">Kernboodschap</span>
          <input type="text" maxLength={200} value={f.message} onChange={set("message")} placeholder="Bijv. vers, snel en om de hoek" />
        </label>
        <label className="mdx-field">
          <span className="mdx-label">Stijl (optioneel)</span>
          <input type="text" maxLength={120} value={f.style} onChange={set("style")} placeholder="Bijv. warm, rustig, premium" />
        </label>
      </div>
      <button type="button" className="button secondary small mdx-ai" disabled={disabled || !ready || busy} onClick={() => void write()}>
        {busy ? <Loader2 size={14} className="mdx-spin" aria-hidden="true" /> : <Mavi size={14} />} {busy ? "Schrijven…" : "Schrijf de videoprompt"}
      </button>
      <small className="mdx-hint">{done ? "De prompt staat hieronder. Pas hem gerust aan; er wordt pas een video gemaakt als je dat bevestigt." : "Kost 1 AI-tekst, geen media-credits. Je past de prompt daarna zelf aan."}</small>
      {error && (
        <p className="mdx-field-error" role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}
