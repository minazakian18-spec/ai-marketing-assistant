"use client";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AudioLines, Clapperboard, History, Loader2, Merge, Pause, Play } from "lucide-react";
import { PageLayout } from "@/components/page-layout";
import { isBrowserDemo } from "@/lib/demo";
import { VIDEO_MODELS, VOICE_MODELS } from "@/lib/media-models";
import { credits, isOpen, mediaApi, newKey, when, type Job, type MediaStatus } from "./media-api";
import { CreditMeter, JobCard, Notice, Segmented, StatusPill, Switch, creditNotice } from "./media-shared";
import { VideoStudio } from "./video-studio";
import { VoiceStudio } from "./voice-studio";
import "@/app/media-studio.css";

// Video Studio (part of Content Studio, powered by Higgsfield): video with
// media credits and the history. Voice-overs (ElevenLabs) and "Samenvoegen"
// stay in the code but are only shown when the server enables them
// (MEDIA_VOICE=on). Everything paid runs on the server; this page shows what
// the server reports and never invents results.

const TABS = [
  ["video", "Video", Clapperboard],
  ["voice", "Voice-over", AudioLines],
  ["combine", "Samenvoegen", Merge],
  ["history", "Geschiedenis", History],
] as const;
type Tab = (typeof TABS)[number][0];

export function MediaStudio() {
  return (
    <Suspense fallback={null}>
      <Studio />
    </Suspense>
  );
}

function Studio() {
  const params = useSearchParams();
  const router = useRouter();
  const raw = params.get("tab");
  const requested: Tab = TABS.some(([k]) => k === raw) ? (raw as Tab) : "video";
  const [demo, setDemo] = useState<boolean | null>(null);
  const [status, setStatus] = useState<MediaStatus | null>(null);
  const [statusError, setStatusError] = useState("");
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [forVideo, setForVideo] = useState<Job | null>(null);

  const loadStatus = useCallback(() => {
    mediaApi
      .status()
      .then((s) => {
        setStatus(s);
        setStatusError("");
      })
      .catch((e) => setStatusError(e.message));
  }, []);
  const loadJobs = useCallback(() => {
    mediaApi
      .jobs()
      .then(setJobs)
      .catch(() => setJobs([]));
  }, []);
  useEffect(() => {
    const d = isBrowserDemo();
    setDemo(d);
    if (d) {
      setJobs([]);
      return;
    }
    loadStatus();
    loadJobs();
  }, [loadStatus, loadJobs]);

  const upsert = useCallback(
    (j: Job) => {
      setJobs((list) => [j, ...(list || []).filter((x) => x.id !== j.id)].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      if (!isOpen(j)) loadStatus();
    },
    [loadStatus],
  );

  // Open videos: ask the server every few seconds (it checks the provider,
  // stores the result in the Bibliotheek and settles the credits).
  const open = useMemo(() => (jobs || []).filter((j) => j.kind === "video" && isOpen(j)).map((j) => j.id), [jobs]);
  const polls = useRef(0);
  useEffect(() => {
    if (!open.length) {
      polls.current = 0;
      return;
    }
    const delay = Math.min(15000, 5000 + polls.current * 1000);
    const t = setTimeout(async () => {
      polls.current++;
      for (const id of open) {
        const j = await mediaApi.job(id).catch(() => null);
        if (j) upsert(j);
      }
    }, delay);
    return () => clearTimeout(t);
  }, [open, upsert]);

  // Voice-over and Samenvoegen only when the server offers voice.
  const voiceOn = !!status?.voice;
  const tabs = TABS.filter(([k]) => voiceOn || (k !== "voice" && k !== "combine"));
  const tab: Tab = tabs.some(([k]) => k === requested) ? requested : "video";
  const c = status?.credits || null;
  const blocked = demo
    ? "Niet beschikbaar in de testmodus."
    : statusError
      ? statusError
      : !status
        ? "Laden…"
        : !c?.ready
          ? "Video Studio wordt nog ingericht."
          : !c.enabled
            ? "Video Studio staat nog uit."
            : c.level === "empty"
              ? "Je media-credits zijn op."
              : "";
  const videoBlocked = blocked || (status && !status.video ? "De videoprovider is nog niet gekoppeld." : "");
  const voiceBlocked = blocked || (status && !status.voice ? "De stemprovider is nog niet gekoppeld." : "");

  return (
    <PageLayout
      title="Video Studio"
      back={{ href: "/studio", label: "Content Studio" }}
      subtitle={
        <>
          Maak korte video&apos;s met AI en gebruik ze in Content Studio. Je betaalt met media-credits. <span className="mdx-powered">Powered by Higgsfield</span>
        </>
      }
      className="mdx"
      actions={<CreditMeter c={c} />}
    >
      <nav className="ws-tabs" aria-label="Video Studio onderdelen">
        {tabs.map(([key, label, Icon]) => (
          <Link key={key} href={"/media?tab=" + key} aria-current={tab === key ? "page" : undefined} scroll={false}>
            <Icon size={16} aria-hidden="true" />
            {label}
          </Link>
        ))}
      </nav>

      {demo && (
        <Notice tone="info">
          <strong>Niet beschikbaar in de testmodus.</strong> Met een echt account maak je hier video&apos;s. Mafix laat geen voorbeeldresultaten zien die niet echt gemaakt zijn.
        </Notice>
      )}
      {!demo && statusError && (
        <Notice
          tone="danger"
          action={
            <button type="button" className="button secondary small" onClick={loadStatus}>
              Opnieuw
            </button>
          }
        >
          {statusError}
        </Notice>
      )}
      {!demo && status && !c?.ready && (
        <Notice tone="warn">
          <strong>Video Studio wordt nog ingericht.</strong> De database-update voor media-credits is nog niet uitgevoerd. Er wordt niets afgeschreven.
        </Notice>
      )}
      {!demo && c?.ready && !c.enabled && (
        <Notice tone="info">
          <strong>Video Studio staat nog uit.</strong> Een beheerder van Mafix zet het aan zodra de koppeling met Higgsfield is getest. Je kunt alvast rondkijken.
        </Notice>
      )}
      {!demo && c?.enabled && creditNotice(c)}

      <div className="workspace-tab-enter" key={tab}>
        {tab === "video" && (
          <VideoStudio
            jobs={jobs || []}
            onJob={upsert}
            blocked={videoBlocked}
            onVoiceOver={
              voiceOn
                ? (j) => {
                    setForVideo(j);
                    router.push("/media?tab=voice", { scroll: false });
                  }
                : undefined
            }
          />
        )}
        {tab === "voice" && <VoiceStudio jobs={jobs || []} onJob={upsert} forVideo={forVideo} clearVideo={() => setForVideo(null)} blocked={voiceBlocked} voicesReady={!demo && !!status?.voice && !!c?.ready} />}
        {tab === "combine" && <Combine jobs={jobs || []} onJob={upsert} mergeOn={!!status?.merge && !!c?.ready} demo={!!demo} />}
        {tab === "history" && <HistoryTab jobs={jobs} onJob={upsert} />}
      </div>
    </PageLayout>
  );
}

/** Video + voice-over: preview together; merge on the server when FFmpeg is set up. */
function Combine({ jobs, onJob, mergeOn, demo }: { jobs: Job[]; onJob: (j: Job) => void; mergeOn: boolean; demo: boolean }) {
  const videos = jobs.filter((j) => (j.kind === "video" || j.kind === "merge") && j.status === "completed" && j.fileId);
  const voices = jobs.filter((j) => j.kind === "voice" && j.status === "completed" && j.fileId);
  const [videoId, setVideoId] = useState("");
  const [voiceId, setVoiceId] = useState("");
  const [keep, setKeep] = useState(false);
  const [volume, setVolume] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Job | null>(null);
  const v = useRef<HTMLVideoElement>(null);
  const a = useRef<HTMLAudioElement>(null);
  const video = videos.find((j) => j.id === videoId) || videos[0] || null;
  const voice = voices.find((j) => j.id === voiceId) || voices.find((j) => j.parentId === video?.id) || voices[0] || null;
  const key = useRef<string | null>(null);

  useEffect(() => {
    if (a.current) a.current.volume = Math.min(1, volume);
    if (v.current) v.current.volume = keep ? 0.25 : 0;
  }, [volume, keep]);

  function toggle() {
    if (!v.current || !a.current) return;
    if (playing) {
      v.current.pause();
      a.current.pause();
      setPlaying(false);
      return;
    }
    v.current.currentTime = 0;
    a.current.currentTime = 0;
    void Promise.all([v.current.play(), a.current.play()]).then(() => setPlaying(true)).catch(() => setPlaying(false));
  }
  async function merge() {
    if (!video?.fileId || !voice?.fileId) return;
    setBusy(true);
    setError("");
    key.current ||= newKey();
    try {
      const j = await mediaApi.create("merge", { videoFileId: video.fileId, audioFileId: voice.fileId, keepOriginal: keep, voiceVolume: volume, title: video.title + " met voice-over" }, key.current);
      key.current = null;
      setResult(j);
      onJob(j);
    } catch (e) {
      key.current = null;
      setError(e instanceof Error ? e.message : "Samenvoegen is niet gelukt.");
    } finally {
      setBusy(false);
    }
  }

  if (demo || !videos.length || !voices.length)
    return (
      <section className="mdx-panel mdx-steps" aria-labelledby="mdx-flow">
        <h2 id="mdx-flow">Van idee tot video met voice-over</h2>
        <ol>
          {[
            ["Script", "Laat Mafix een script en een videobeschrijving schrijven, of schrijf ze zelf.", "/media?tab=voice"],
            ["Video", "Maak een video van tekst, een foto of een bestaande video.", "/media?tab=video"],
            ["Voice-over", "Kies een stem en laat je script inspreken.", "/media?tab=voice"],
            ["Samenvoegen", "Leg de voice-over onder de video en bekijk het resultaat.", null],
            ["Bibliotheek en Content Studio", "Alles komt in je Bibliotheek; met In Content Studio schrijf je de tekst en kies je een moment.", "/library"],
          ].map(([t, d, href], i) => (
            <li key={t}>
              <span className="mdx-step-n">{i + 1}</span>
              <div>
                <strong>{t}</strong>
                <p>{d}</p>
              </div>
              {href && (
                <Link href={href} className="button secondary small">
                  Openen
                </Link>
              )}
            </li>
          ))}
        </ol>
        {!demo && <p className="mdx-hint">{!videos.length ? "Maak eerst een video." : "Maak nog een voice-over."} Daarna kun je ze hier samen bekijken{mergeOn ? " en samenvoegen" : ""}.</p>}
      </section>
    );

  return (
    <div className="mdx-split">
      <section className="mdx-panel" aria-labelledby="mdx-combine-title">
        <header className="mdx-panel-head">
          <h2 id="mdx-combine-title">Voice-over onder een video</h2>
        </header>
        <div className="mdx-grid2">
          <div className="mdx-field">
            <label htmlFor="mdx-c-video" className="mdx-label">
              Video
            </label>
            <select id="mdx-c-video" value={video?.id || ""} onChange={(e) => setVideoId(e.target.value)}>
              {videos.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title} · {when(j.createdAt)}
                </option>
              ))}
            </select>
          </div>
          <div className="mdx-field">
            <label htmlFor="mdx-c-voice" className="mdx-label">
              Voice-over
            </label>
            <select id="mdx-c-voice" value={voice?.id || ""} onChange={(e) => setVoiceId(e.target.value)}>
              {voices.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title.slice(0, 60)} · {when(j.createdAt)}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="mdx-preview">
          {video?.url && <video ref={v} src={video.url} playsInline muted={!keep} preload="metadata" onEnded={() => (a.current?.pause(), setPlaying(false))} />}
          {voice?.url && <audio ref={a} src={voice.url} preload="metadata" />}
          <button type="button" className="button secondary" onClick={toggle} disabled={!video?.url || !voice?.url}>
            {playing ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />} {playing ? "Stoppen" : "Samen afspelen"}
          </button>
        </div>
        <Switch checked={keep} onChange={setKeep} hint="Het geluid van de video blijft zacht hoorbaar onder de stem.">
          Origineel geluid behouden
        </Switch>
        <div className="mdx-field">
          <label htmlFor="mdx-c-vol" className="mdx-label">
            Volume voice-over <output>{Math.round(volume * 100)}%</output>
          </label>
          <input id="mdx-c-vol" type="range" min={0.2} max={2} step={0.1} value={volume} onChange={(e) => setVolume(Number(e.target.value))} />
        </div>
        <footer className="mdx-submit">
          {mergeOn ? (
            <>
              <p className="mdx-estimate">
                <strong>Gratis</strong>
                <span>Samenvoegen gebeurt op de server van Mafix en kost geen credits. Het resultaat komt in je Bibliotheek.</span>
              </p>
              {error && (
                <p className="mdx-field-error" role="alert">
                  {error}
                </p>
              )}
              <button type="button" className="button primary" disabled={busy || !video?.fileId || !voice?.fileId} onClick={() => void merge()}>
                {busy ? <Loader2 size={15} className="mdx-spin" aria-hidden="true" /> : <Merge size={15} aria-hidden="true" />} {busy ? "Samenvoegen…" : "Samenvoegen tot één video"}
              </button>
            </>
          ) : (
            <Notice tone="info">Samenvoegen tot één bestand is op deze server nog niet ingericht. Je kunt video en voice-over hier samen bekijken en los downloaden.</Notice>
          )}
        </footer>
      </section>
      <aside className="mdx-side" aria-label="Resultaat">
        <div className="mdx-side-head">
          <h2>Resultaat</h2>
        </div>
        {result ? (
          <JobCard job={result} onChange={onJob} />
        ) : (
          <div className="mdx-empty">
            <Merge size={22} aria-hidden="true" />
            <p>De samengevoegde video verschijnt hier en in je Bibliotheek.</p>
          </div>
        )}
      </aside>
    </div>
  );
}

const MODEL_LABEL = Object.fromEntries([...VIDEO_MODELS.map((m) => [m.id, m.label]), ...VOICE_MODELS.map((m) => [m.id, "ElevenLabs " + m.label]), ["ffmpeg", "Samengevoegd"]]);
const KIND_LABEL = { video: "Video", voice: "Voice-over", merge: "Samengevoegd" } as const;

function HistoryTab({ jobs, onJob }: { jobs: Job[] | null; onJob: (j: Job) => void }) {
  const [kind, setKind] = useState<"all" | Job["kind"]>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  if (jobs === null)
    return (
      <div className="mdx-panel" aria-busy="true">
        {Array.from({ length: 5 }, (_, i) => (
          <span key={i} className="mdx-skel is-row" />
        ))}
      </div>
    );
  const list = jobs.filter((j) => kind === "all" || j.kind === kind);
  const charged = jobs.reduce((n, j) => n + (j.chargedCredits || 0), 0);
  return (
    <section className="mdx-panel" aria-labelledby="mdx-hist">
      <header className="mdx-panel-head">
        <h2 id="mdx-hist">Geschiedenis</h2>
        <Segmented
          label="Soort"
          value={kind}
          options={[
            { value: "all", label: "Alles" },
            { value: "video", label: "Video" },
            { value: "voice", label: "Voice-over" },
            { value: "merge", label: "Samengevoegd" },
          ]}
          onChange={setKind}
        />
      </header>
      {list.length ? (
        <>
          <div className="mdx-table-wrap">
            <table className="mdx-table">
              <thead>
                <tr>
                  <th scope="col">Wat</th>
                  <th scope="col">Model</th>
                  <th scope="col">Status</th>
                  <th scope="col" className="is-num">
                    Credits
                  </th>
                  <th scope="col">Gemaakt</th>
                  <th scope="col">
                    <span className="sr-only">Acties</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.map((j) => (
                  <HistoryRow key={j.id} job={j} open={openId === j.id} toggle={() => setOpenId(openId === j.id ? null : j.id)} onJob={onJob} />
                ))}
              </tbody>
            </table>
          </div>
          <p className="mdx-hint">
            {credits(charged)} afgeschreven in deze lijst. Mislukte en geannuleerde opdrachten kosten niets. Bestanden blijven in je Bibliotheek tot je ze verwijdert.
          </p>
        </>
      ) : (
        <div className="mdx-empty">
          <History size={22} aria-hidden="true" />
          <p>Nog niets gemaakt. Je video&apos;s, voice-overs en samengevoegde video&apos;s verschijnen hier.</p>
        </div>
      )}
    </section>
  );
}

function HistoryRow({ job, open, toggle, onJob }: { job: Job; open: boolean; toggle: () => void; onJob: (j: Job) => void }) {
  return (
    <>
      <tr className={open ? "is-open" : undefined}>
        <td>
          <span className="mdx-what">
            <small>{KIND_LABEL[job.kind]}</small>
            <strong title={job.title}>{job.title || "Zonder titel"}</strong>
          </span>
        </td>
        <td>{MODEL_LABEL[job.model] || job.model}</td>
        <td>
          <StatusPill job={job} />
        </td>
        <td className="is-num">{job.kind === "merge" ? "—" : job.chargedCredits !== null ? job.chargedCredits : job.reservedCredits ? `${job.reservedCredits} gereserveerd` : 0}</td>
        <td>{when(job.createdAt)}</td>
        <td>
          <button type="button" className="button secondary small" aria-expanded={open} onClick={toggle}>
            {open ? "Sluiten" : "Bekijken"}
          </button>
        </td>
      </tr>
      {open && (
        <tr className="mdx-row-detail">
          <td colSpan={6}>
            <JobCard job={job} onChange={onJob} />
          </td>
        </tr>
      )}
    </>
  );
}
