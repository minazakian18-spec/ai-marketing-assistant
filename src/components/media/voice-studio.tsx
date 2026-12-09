"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AudioLines, Clapperboard, Loader2, Pause, Play, X } from "lucide-react";
import { VOICE_MODELS, voiceModel } from "@/lib/media-models";
import { credits, mediaApi, newKey, type Estimate, type Job, type Voice } from "./media-api";
import { EstimateLine, JobCard, ScriptHelper, Segmented, Switch } from "./media-shared";

type Settings = { stability: number; similarityBoost: number; style: number; speed: number; speakerBoost: boolean };
const DEFAULTS: Settings = { stability: 0.5, similarityBoost: 0.75, style: 0, speed: 1, speakerBoost: true };

export function VoiceStudio({ jobs, onJob, forVideo, clearVideo, blocked, voicesReady }: { jobs: Job[]; onJob: (j: Job) => void; forVideo: Job | null; clearVideo: () => void; blocked: string; voicesReady: boolean }) {
  const [text, setText] = useState("");
  const [language, setLanguage] = useState<"nl" | "en">("nl");
  const [modelId, setModelId] = useState(VOICE_MODELS[0].id);
  const [voices, setVoices] = useState<Voice[] | null>(null);
  const [voicesError, setVoicesError] = useState("");
  const [voice, setVoice] = useState<Voice | null>(null);
  const [gender, setGender] = useState<"all" | "female" | "male">("all");
  const [s, setS] = useState<Settings>(DEFAULTS);
  const [estimate, setEstimate] = useState<Estimate | null>(null);
  const [estimating, setEstimating] = useState(false);
  const [estimateError, setEstimateError] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [playing, setPlaying] = useState<string | null>(null);
  const player = useRef<HTMLAudioElement | null>(null);
  const key = useRef<string | null>(null);
  const m = voiceModel(modelId)!;
  const seconds = typeof forVideo?.settings.duration === "number" ? forVideo.settings.duration : 30;

  useEffect(() => {
    if (!voicesReady) return;
    mediaApi
      .voices()
      .then((v) => {
        setVoices(v);
        setVoice((cur) => cur || v[0] || null);
      })
      .catch((e) => {
        setVoices([]);
        setVoicesError(e.message);
      });
  }, [voicesReady]);
  useEffect(() => () => player.current?.pause(), []);

  function preview(v: Voice) {
    if (!v.preview) return;
    if (playing === v.id) {
      player.current?.pause();
      setPlaying(null);
      return;
    }
    player.current?.pause();
    const a = new Audio(v.preview);
    a.onended = () => setPlaying(null);
    player.current = a;
    void a.play().then(() => setPlaying(v.id)).catch(() => setPlaying(null));
  }

  const shown = useMemo(() => (voices || []).filter((v) => gender === "all" || v.gender === gender), [voices, gender]);
  const input = useMemo(() => ({ text: text.trim(), voiceId: voice?.id || "", voiceName: voice?.name, model: modelId, language, settings: s, parentId: forVideo?.id }), [text, voice, modelId, language, s, forVideo]);
  const invalid = !voice ? "Kies een stem." : input.text.length < 2 ? "Schrijf eerst de tekst die moet worden ingesproken." : input.text.length > m.maxChars ? `Gebruik maximaal ${m.maxChars.toLocaleString("nl-NL")} tekens.` : "";

  useEffect(() => {
    setEstimateError("");
    if (invalid || blocked) {
      setEstimate(null);
      return;
    }
    let live = true;
    setEstimating(true);
    const t = setTimeout(() => {
      mediaApi
        .estimate("voice", input)
        .then((e) => live && setEstimate(e))
        .catch((e) => live && (setEstimate(null), setEstimateError(e.message)))
        .finally(() => live && setEstimating(false));
    }, 500);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [input, invalid, blocked]);

  async function create() {
    if (invalid || busy) return;
    setBusy(true);
    setError("");
    key.current ||= newKey();
    try {
      onJob(await mediaApi.create("voice", input, key.current));
      key.current = null;
    } catch (e) {
      key.current = null;
      setError(e instanceof Error ? e.message : "De voice-over maken is niet gelukt.");
    } finally {
      setBusy(false);
    }
  }

  const words = input.text ? input.text.split(/\s+/).length : 0;
  const recent = jobs.filter((j) => j.kind === "voice").slice(0, 4);
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS({ ...s, [k]: v });

  return (
    <div className="mdx-split">
      <section className="mdx-panel" aria-labelledby="mdx-voice-title">
        <header className="mdx-panel-head">
          <h2 id="mdx-voice-title">Nieuwe voice-over</h2>
        </header>
        {forVideo && (
          <div className="mdx-for">
            <Clapperboard size={15} aria-hidden="true" />
            <span>
              Voor video <strong>{forVideo.title}</strong> · ongeveer {seconds} seconden, dus zo&apos;n {Math.round(seconds * 2.4)} woorden.
            </span>
            <button type="button" className="ui-icon-button" aria-label="Losmaken van video" onClick={clearVideo}>
              <X size={14} />
            </button>
          </div>
        )}

        <div className="mdx-field">
          <div className="mdx-label-row">
            <label htmlFor="mdx-script" className="mdx-label">
              Tekst
            </label>
            <ScriptHelper kind="voiceover" seconds={seconds} language={language} onText={setText} disabled={!!blocked} />
          </div>
          <textarea id="mdx-script" rows={7} value={text} maxLength={m.maxChars + 200} onChange={(e) => setText(e.target.value)} placeholder="Bijv. Nieuw bij ons: de lunchkaart van het voorjaar. Verse soepen, lichte salades en ons zuurdesembrood. Kom proeven, je bent welkom." />
          <small className={"mdx-hint mdx-count" + (input.text.length > m.maxChars ? " is-over" : "")}>
            {input.text.length.toLocaleString("nl-NL")} / {m.maxChars.toLocaleString("nl-NL")} tekens{words ? ` · ${words} ${words === 1 ? "woord" : "woorden"} · ongeveer ${Math.max(1, Math.round(words / 2.4))} ${Math.max(1, Math.round(words / 2.4)) === 1 ? "seconde" : "seconden"}` : ""}
          </small>
        </div>

        <div className="mdx-grid2">
          <div className="mdx-field">
            <span className="mdx-label">Taal</span>
            <Segmented label="Taal" value={language} options={[{ value: "nl", label: "Nederlands" }, { value: "en", label: "Engels" }]} onChange={setLanguage} />
          </div>
          <div className="mdx-field">
            <label htmlFor="mdx-voice-model" className="mdx-label">
              Model
            </label>
            <select id="mdx-voice-model" value={modelId} onChange={(e) => setModelId(e.target.value)}>
              {VOICE_MODELS.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.label} — {x.description}
                </option>
              ))}
            </select>
          </div>
        </div>

        <fieldset className="mdx-field">
          <legend className="mdx-label-row">
            <span className="mdx-label">Stem</span>
            <Segmented
              label="Filter stemmen"
              value={gender}
              options={[
                { value: "all", label: "Alle" },
                { value: "female", label: "Vrouw" },
                { value: "male", label: "Man" },
              ]}
              onChange={setGender}
            />
          </legend>
          {!voicesReady ? (
            <p className="mdx-hint mdx-hint-box">{blocked || "Stemmen zijn beschikbaar zodra Voice Studio is ingericht."}</p>
          ) : voices === null ? (
            <div className="mdx-voices" aria-busy="true" aria-label="Stemmen laden">
              {Array.from({ length: 6 }, (_, i) => (
                <span key={i} className="mdx-skel" />
              ))}
            </div>
          ) : voicesError ? (
            <p className="mdx-field-error" role="alert">
              {voicesError}
            </p>
          ) : (
            <ul className="mdx-voices" role="radiogroup" aria-label="Stemmen">
              {shown.map((v) => (
                <li key={v.id}>
                  <div className={"mdx-voice" + (voice?.id === v.id ? " is-on" : "")}>
                    <button type="button" role="radio" aria-checked={voice?.id === v.id} className="mdx-voice-pick" onClick={() => setVoice(v)}>
                      <strong>{v.name}</strong>
                      <small>{[v.gender === "female" ? "Vrouw" : v.gender === "male" ? "Man" : "", v.age, v.accent].filter(Boolean).join(" · ") || v.description.slice(0, 60)}</small>
                      {v.languages.includes("nl") && <em>Spreekt Nederlands</em>}
                    </button>
                    {v.preview && (
                      <button type="button" className="ui-icon-button mdx-voice-play" aria-label={(playing === v.id ? "Stop voorbeeld van " : "Luister naar ") + v.name} onClick={() => preview(v)}>
                        {playing === v.id ? <Pause size={14} /> : <Play size={14} />}
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <small className="mdx-hint">Standaardstemmen van ElevenLabs, geschikt voor commercieel gebruik. Mavix kloont geen stemmen.</small>
        </fieldset>

        <details className="mdx-advanced">
          <summary>Stem fijnstellen</summary>
          {(
            [
              ["stability", "Stabiliteit", "Lager klinkt levendiger, hoger rustiger en gelijkmatiger.", 0, 1, 0.05],
              ["similarityBoost", "Gelijkenis met de stem", "Hoe dicht de opname bij de originele stem blijft.", 0, 1, 0.05],
              ["style", "Expressie", "Meer nadruk en emotie; kan minder stabiel klinken.", 0, 1, 0.05],
              ["speed", "Tempo", "1,0 is normaal.", 0.7, 1.2, 0.05],
            ] as const
          ).map(([k, label, hint, min, max, step]) => (
            <div key={k} className="mdx-field">
              <label htmlFor={"mdx-" + k} className="mdx-label">
                {label} <output>{s[k].toFixed(2).replace(".", ",")}</output>
              </label>
              <input id={"mdx-" + k} type="range" min={min} max={max} step={step} value={s[k]} onChange={(e) => set(k, Number(e.target.value))} />
              <small className="mdx-hint">{hint}</small>
            </div>
          ))}
          <Switch checked={s.speakerBoost} onChange={(v) => set("speakerBoost", v)} hint="Iets duidelijker, vooral bij achtergrondmuziek.">
            Stem versterken
          </Switch>
          <button type="button" className="button secondary small" onClick={() => setS(DEFAULTS)}>
            Standaard herstellen
          </button>
        </details>

        <footer className="mdx-submit">
          <EstimateLine e={estimate} loading={estimating} error={estimateError} blocked={blocked} />
          {error && (
            <p className="mdx-field-error" role="alert">
              {error}
            </p>
          )}
          <button type="button" className="button primary" disabled={!!invalid || !!blocked || busy || !estimate} onClick={() => void create()} title={blocked || invalid || undefined}>
            {busy ? <Loader2 size={15} className="mdx-spin" aria-hidden="true" /> : <AudioLines size={15} aria-hidden="true" />}
            {busy ? "Voice-over maken…" : estimate ? `Maak voice-over · ${credits(estimate.reserve)}` : "Maak voice-over"}
          </button>
          {invalid && !blocked && <small className="mdx-hint">{invalid}</small>}
        </footer>
      </section>

      <aside className="mdx-side" aria-label="Laatste voice-overs">
        <div className="mdx-side-head">
          <h2>Laatste voice-overs</h2>
          {recent.length > 0 && <Link href="/media?tab=history">Alles</Link>}
        </div>
        {recent.length ? (
          recent.map((j) => <JobCard key={j.id} job={j} onChange={onJob} compact />)
        ) : (
          <div className="mdx-empty">
            <AudioLines size={22} aria-hidden="true" />
            <p>Je voice-overs verschijnen hier en staan als MP3 in je Bibliotheek.</p>
          </div>
        )}
      </aside>
    </div>
  );
}
