"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  Eye,
  FileText,
  Gift,
  Heart,
  ImageOff,
  Image as ImageIcon,
  Lightbulb,
  Loader2,
  Lock,
  MailCheck,
  Monitor,
  Newspaper,
  PartyPopper,
  PenLine,
  RefreshCw,
  Send,
  Smartphone,
  Sparkles,
  Tag,
  Undo2,
  Users,
  Wand2,
} from "lucide-react";
import { MOBILE, usePanel } from "@/components/mobile/use-panel";
import { useWorkspace } from "@/components/workspace-provider";
import { ConfirmDialog } from "@/components/account/confirm-dialog";
import { LibraryPicker } from "@/components/library/library-picker";
import { PlanningNotice } from "@/components/calendar/planning-notice";
import { isBrowserDemo } from "@/lib/demo";
import { editContentText, generateEmailCampaign, generateEmailIdeas, generateImage, type ContentEditAction } from "@/lib/api-client";
import type { EmailCampaign } from "@/lib/email-model";
import {
  EMAIL_LENGTHS,
  EMAIL_TONES,
  EMAIL_TYPES,
  RESULT_STEP,
  WIZARD_FLOW,
  WIZARD_STEPS,
  contentFields,
  emptyFinish,
  migrateWizard,
  styleDefaults,
  type EmailFinish,
  type EmailStyle,
  audienceCounts,
  audienceLabel,
  audienceOptions,
  emailTypeById,
  emptyWizardState,
  generationKey,
  productNames,
  subjectChoices,
  suggestedSendTime,
  toggleAudience,
  typeForKind,
  wizardDefaults,
  type EmailImageSource,
  type EmailTypeId,
  type EmailWizardState,
  type TopicIdea,
} from "@/lib/email-wizard";
import { audienceFilter, splitAudience } from "@/lib/email-send";
import { isDataImage, mediaRef } from "@/lib/media-ref";
import { SendPanel } from "./send-panel";

// E-mail > Maken: one e-mail in five steps for owners without marketing
// knowledge (Doel, Doelgroep, Inhoud, Schrijfstijl, Afronding). "Genereer
// e-mail" then makes one AI call; checking, adjusting and sending follow on a
// separate screen (RESULT_STEP), so nothing is generated per step. The
// e-mail is saved as a draft after every change once a type is chosen
// (campaign.wizard), so the owner can stop and continue later. Sending,
// test e-mails and statistics reuse the existing campaign sender
// (/api/email/send), which only mails contacts with a recorded opt-in and
// always adds an unsubscribe link.

const TYPE_ICON: Record<EmailTypeId, typeof Gift> = { offer: Tag, newsletter: Newspaper, product: Sparkles, event: PartyPopper, winback: Heart, thanks: Gift };
const STEP_TITLE = ["Wat is het doel van je e-mail?", "Voor wie is deze e-mail?", "Wat wil je vertellen?", "Hoe klinkt je e-mail?", "Afronding", "Controleren en versturen"];
const STEP_LEAD = [
  "Kies wat het beste past. Mafix stemt de tekst daarop af.",
  "Kies één of meer groepen uit je Contacten. Alleen mensen die zelf toestemming gaven (opt-in) krijgen je e-mail.",
  "Schrijf in je eigen woorden wat je wilt vertellen. Een paar woorden is genoeg; vul alleen in wat bij je doel hoort.",
  "Overgenomen uit je merkstem in de Brand Hub. Pas alleen aan wat voor deze e-mail anders moet.",
  "De laatste details en een samenvatting. Daarna schrijft Mafix je e-mail in één keer.",
  "Kies een onderwerpregel, lees de tekst na en verstuur of plan je e-mail.",
];
const QUICK_EDITS: [ContentEditAction, string][] = [
  ["shorter", "Korter"],
  ["professional", "Professioneler"],
  ["friendly", "Vriendelijker"],
  ["rewrite", "Anders verwoorden"],
];
const LANG_LABEL = { nl: "Nederlands", en: "Engels" } as const;
const niceDate = (d: string) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(d + "T12:00:00").toLocaleDateString("nl-NL", { day: "numeric", month: "long", year: "numeric" }) : d);
const SAVE_MS = 800;

type Content = { subject: string; preview: string; body: string };
type Preflight = { capability: { ready: boolean; testReady: boolean; message: string }; recipients: number | null };

const footerOf = (p: { name?: string; address?: string; postalCode?: string; city?: string }) => [p.name || "Jouw bedrijfsnaam", p.address, p.postalCode, p.city].filter(Boolean).join(" · ");
const withScheme = (url: string) => {
  const u = url.trim();
  return !u || /^https?:\/\//i.test(u) ? u : "https://" + u.replace(/^\/+/, "");
};
const fmtDate = (v: string) => (v ? new Date(v).toLocaleString("nl-NL", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) : "");

async function dataUrlToFile(src: string) {
  const blob = await (await fetch(src)).blob();
  return new File([blob], "e-mail-afbeelding." + (blob.type.split("/")[1] || "jpg"), { type: blob.type });
}

export function EmailWizard({
  initial,
  initialDate,
  initialAudience,
  initialBrief = "",
  fromCalendar = false,
  returnDate,
  manualStart = false,
  onSave,
  onRestart,
}: {
  initial?: EmailCampaign;
  initialDate?: string;
  initialAudience?: string;
  initialBrief?: string;
  fromCalendar?: boolean;
  returnDate?: string;
  manualStart?: boolean;
  onSave: (c: EmailCampaign) => Promise<boolean>;
  /** Start a new, empty e-mail (the page remounts the wizard). */
  onRestart: () => void;
}) {
  const { data, ready } = useWorkspace();
  const demo = isBrowserDemo();
  const profile = data.profile;
  const settings = data.email?.settings;

  // ---------------------------------------------------------------- state
  const [record, setRecord] = useState<EmailCampaign | undefined>(initial);
  const [w, setW] = useState<EmailWizardState>(() => {
    if (!initial) return { ...emptyWizardState(), manual: manualStart };
    if (initial.wizard) {
      const m = migrateWizard(initial.wizard);
      return { ...m, step: initial.status === "draft" || initial.status === "blocked" ? m.step : RESULT_STEP };
    }
    // Made before the wizard (old editor, autopilot): open it at the check step.
    const type = typeForKind(initial.kind);
    const base = { ...emptyWizardState(), type, step: initial.body.trim() ? RESULT_STEP : 3, image: (initial.hero ? "brand" : "none") as EmailImageSource, flow: WIZARD_FLOW };
    return initial.body.trim() ? { ...base, generatedFrom: generationKey({ type, audience: initial.audience, topic: initial.prompt, product: "", offer: "", code: "", cta: initial.cta }) } : base;
  });
  const [step, setStep] = useState<number>(w.step);
  const [topic, setTopic] = useState(initial?.prompt || initialBrief);
  const [audience, setAudience] = useState(initial?.audience || initialAudience || "Alle contacten");
  const [cta, setCta] = useState(initial?.cta || "");
  const [ctaUrl, setCtaUrl] = useState(initial?.ctaUrl || "");
  const [hero, setHero] = useState(initial?.hero || "");
  const [content, setContent] = useState<Content>({ subject: initial?.subject || "", preview: initial?.preview || "", body: initial?.body || "" });
  const [subjects, setSubjects] = useState<string[]>(initial?.subjects?.length ? initial.subjects : initial?.subject ? [initial.subject] : []);
  const plannedDate = initialDate || initial?.date || "";
  const suggestion = useMemo(() => suggestedSendTime(new Date(), settings), [settings]);
  const [scheduleAt, setScheduleAt] = useState(plannedDate || suggestion.value);
  const [device, setDevice] = useState<"desktop" | "mobile">(() => (typeof window !== "undefined" && window.matchMedia(MOBILE).matches ? "mobile" : "desktop"));
  const [busy, setBusy] = useState<"" | "generate" | "ideas" | "image" | "edit" | "test" | "send" | "schedule" | "upload">("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [ideas, setIdeas] = useState<TopicIdea[]>([]);
  const [ideasNote, setIdeasNote] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [saved, setSaved] = useState<"idle" | "saving" | "saved">(initial ? "saved" : "idle");
  const [done, setDone] = useState<"" | "sent" | "scheduled" | "draft">("");
  const [doneInfo, setDoneInfo] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirm, setConfirm] = useState<"" | "send" | "test">("");
  const [preflight, setPreflight] = useState<Preflight | null>(null);
  /** Prices, percentages or codes in the generated text that the owner did not give. */
  const [warnings, setWarnings] = useState<string[]>([]);
  const [ctaOptions, setCtaOptions] = useState<string[]>([]);
  const timer = useRef<number | undefined>(undefined);
  const idRef = useRef(initial?.id || "");
  const inflight = useRef<Promise<unknown> | null>(null);
  const edited = useRef(false);

  const type = emailTypeById(w.type);
  const products = productNames(profile);
  const offers = (profile.offers || "")
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);
  const options = useMemo(() => audienceOptions(data.contacts || []), [data.contacts]);
  const counts = useMemo(() => audienceCounts(audience, data.contacts || []), [audience, data.contacts]);
  const recipientCount = preflight?.recipients ?? counts.optIn;
  const fields = contentFields(w.type);
  const style: EmailStyle = w.style || styleDefaults(profile);
  const finish: EmailFinish = w.finish || { ...emptyFinish(), sender: profile.name || "" };
  const setStyle = (patch: Partial<EmailStyle>) => updateW({ style: { ...style, ...patch } });
  const setFinish = (patch: Partial<EmailFinish>) => updateW({ finish: { ...finish, ...patch } });
  const key = generationKey({ type: w.type, audience, topic, product: w.product, offer: w.offer, code: w.code, cta, style: w.style, finish: w.finish, eventInfo: w.eventInfo });
  const stale = !!content.body.trim() && !!w.generatedFrom && key !== w.generatedFrom;

  // Latest values for timers and async handlers.
  const latest = useRef({ w, step, topic, audience, cta, ctaUrl, hero, content, subjects, record, onSave, done });
  latest.current = { w, step, topic, audience, cta, ctaUrl, hero, content, subjects, record, onSave, done };

  // ------------------------------------------------------------ persisting
  const build = useCallback(
    (status: EmailCampaign["status"], date: string, patch: Partial<EmailCampaign> = {}): EmailCampaign => {
      const s = latest.current;
      const t = emailTypeById(s.w.type);
      const now = new Date().toISOString();
      const prev = s.record;
      return {
        ...(prev || {}),
        id: idRef.current || (idRef.current = crypto.randomUUID()),
        title: s.topic.trim().slice(0, 120) || t?.label || "Nieuwe e-mail",
        kind: t?.kind || prev?.kind || "Create Campaign",
        prompt: s.topic.trim().slice(0, 1500),
        subject: s.content.subject,
        preview: s.content.preview,
        sender: s.w.finish?.sender?.trim().slice(0, 80) || prev?.sender || profile.name || "Ons team",
        audience: s.audience,
        body: s.content.body,
        cta: s.cta.trim(),
        ctaUrl: withScheme(s.ctaUrl),
        hero: s.hero,
        footer: prev?.footer || footerOf(profile),
        status,
        date,
        createdAt: prev?.createdAt || now,
        updatedAt: now,
        source: prev?.source || "manual",
        variant: prev?.variant || 0,
        reason: "",
        subjects: s.subjects.slice(0, 3),
        wizard: { ...s.w, step: s.step },
        ...patch,
      };
    },
    [profile],
  );

  const persist = useCallback(
    async (status: EmailCampaign["status"] = "draft", date = plannedDate, patch: Partial<EmailCampaign> = {}) => {
      // One save at a time: the workspace refuses a save while another runs.
      while (inflight.current) await inflight.current.catch(() => {});
      const next = build(status, date, patch);
      setSaved("saving");
      const run = latest.current.onSave(next);
      inflight.current = run;
      const ok = await run.finally(() => {
        inflight.current = null;
      });
      setSaved(ok ? "saved" : "idle");
      if (ok) {
        setRecord(next);
        latest.current = { ...latest.current, record: next };
      }
      return ok ? next : null;
    },
    [build, plannedDate],
  );

  // Autosave shortly after every change, once there is a type. A change to
  // the e-mail makes it a draft again (it needs a new check); only moving
  // between steps keeps an approved or scheduled e-mail as it is.
  const touch = useCallback(
    (edit = true) => {
      if (edit) edited.current = true;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        const s = latest.current;
        if (!s.w.type || s.done) return;
        const keep = !edited.current && s.record && (s.record.status === "approved" || s.record.status === "scheduled");
        void persist(keep ? s.record!.status : "draft", s.record?.date ?? plannedDate);
      }, SAVE_MS);
    },
    [persist, plannedDate],
  );
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const updateW = (patch: Partial<EmailWizardState>) => {
    setW((cur) => ({ ...cur, ...patch }));
    touch();
  };
  const change = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    touch();
  };

  // ------------------------------------------------------------ navigation
  // Entering the details: empty fields are filled in from the Brand Hub
  // (also when the Brand Hub was completed after the type was chosen).
  function fillDetails() {
    const s = latest.current;
    if (!s.w.type || s.w.generatedFrom) return;
    const d = wizardDefaults(s.w.type, profile);
    if (!s.cta.trim()) setCta(d.cta);
    if (!s.ctaUrl.trim() && d.ctaUrl) setCtaUrl(d.ctaUrl);
    if (!s.w.offer.trim() && d.offer) setW((cur) => ({ ...cur, offer: d.offer }));
    if (!s.hero && d.hero && s.w.image === "none" && s.w.step < 3) {
      setHero(d.hero);
      setW((cur) => ({ ...cur, image: "brand" }));
    }
  }

  function show(next: number) {
    setError("");
    setMessage("");
    if (next === 3) fillDetails();
    setStep(next);
    // Schrijfstijl and Afronding start from the Brand Hub (stored once shown, so later Brand Hub changes do not shift them).
    setW((cur) => ({ ...cur, step: next, ...(next >= 4 && !cur.style ? { style: styleDefaults(profile) } : {}), ...(next >= 5 && !cur.finish ? { finish: { ...emptyFinish(), sender: profile.name || "" } } : {}) }));
    touch(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
    // "Genereer e-mail": one generation, only when there is no text yet (a changed brief offers a new one on the result screen).
    if (next === RESULT_STEP && !latest.current.w.manual && !latest.current.content.body.trim()) void generate();
  }

  // Phone: Back goes one step back, not out of the wizard.
  usePanel(done || !ready ? 0 : step - 1, () => (busy ? false : show(step - 1)), false);
  function go(next: number) {
    if (next > step) {
      if (step === 1 && !w.type) return setError("Kies eerst wat voor e-mail je wilt sturen.");
      if (step === 3 && !w.manual && topic.trim().length < 3) return setError("Vertel in een paar woorden waar je e-mail over gaat, of klik op “Geef me ideeën”.");
    }
    show(next);
  }

  function chooseType(id: EmailTypeId) {
    const d = wizardDefaults(id, profile);
    const prevDefault = emailTypeById(w.type)?.cta;
    // Fill in from the Brand Hub, without overwriting what the owner typed.
    if (!cta.trim() || cta === prevDefault) setCta(d.cta);
    if (!ctaUrl.trim()) setCtaUrl(d.ctaUrl);
    if (!record && !hero && d.hero) setHero(d.hero);
    setW((cur) => ({ ...cur, type: id, offer: cur.offer || d.offer, image: !record && !hero && d.hero ? d.image : cur.image }));
    touch();
    window.setTimeout(() => show(2), 250);
  }

  // ------------------------------------------------------------ step 3
  async function loadIdeas() {
    if (!w.type || busy) return;
    setBusy("ideas");
    setError("");
    try {
      const r = await generateEmailIdeas(w.type, profile);
      setIdeas(r.ideas);
      setIdeasNote(r.notice || (r.example && demo ? "Voorbeeldideeën uit de testmodus, op basis van het seizoen en je Brand Hub." : ""));
    } finally {
      setBusy("");
    }
  }

  // ------------------------------------------------------------ step 4
  async function makeImage() {
    if (busy) return;
    setError("");
    const brief = (topic.trim() || type?.label || "").slice(0, 600);
    if (brief.length < 3) return setError("Vul eerst bij stap 3 in waar je e-mail over gaat.");
    setBusy("image");
    try {
      const brand = (profile.media || []).slice(0, 3);
      const image = await generateImage({ mode: "generate", brief: "Afbeelding bovenaan een e-mail van het bedrijf over: " + brief, format: "square", references: brand, referenceKind: brand.length ? "brand" : "inspiration", useBrand: true });
      setHero(image);
      updateW({ image: "ai" });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Mafix kon nu geen afbeelding maken. Probeer het later opnieuw.");
    } finally {
      setBusy("");
    }
  }

  // ------------------------------------------------------------ step 5
  async function generate() {
    const s = latest.current;
    const t = emailTypeById(s.w.type);
    if (!t) return;
    setBusy("generate");
    setError("");
    setMessage("");
    try {
      const variant = (s.record?.variant ?? -1) + 1;
      const st = s.w.style || styleDefaults(profile);
      const fin = s.w.finish;
      const f = contentFields(s.w.type);
      const c = (await generateEmailCampaign({
        prompt: s.topic.trim() || t.label,
        kind: t.kind,
        profile,
        audience: s.audience,
        product: f.product ? s.w.product : "",
        offer: f.offer ? s.w.offer : "",
        useWebsite: false,
        variant,
        cta: s.cta.trim() || undefined,
        goal: t.goal,
        code: f.code ? s.w.code.trim() || undefined : undefined,
        tone: st.tone,
        length: st.length,
        language: st.language,
        address: st.address,
        emoji: st.emoji,
        eventInfo: f.event ? s.w.eventInfo?.trim() || undefined : undefined,
        contact: fin?.contact.trim() || undefined,
        deadline: fin?.deadline ? niceDate(fin.deadline) : undefined,
        sender: fin?.sender.trim() || undefined,
        extra: fin?.extra.trim() || undefined,
      })) as EmailCampaign & { warnings?: string[] };
      if (s.content.body.trim()) setHistory((h) => [...h.slice(-9), s.content.body]);
      const next = { subject: c.subject, preview: c.preview, body: c.body };
      const options = subjectChoices(c.subject, c.subjects || []);
      setContent(next);
      setSubjects(options);
      setWarnings(Array.isArray(c.warnings) ? c.warnings : []);
      setCtaOptions([]);
      if (!s.cta.trim() && c.cta) setCta(c.cta);
      const k = generationKey({ type: s.w.type, audience: s.audience, topic: s.topic, product: s.w.product, offer: s.w.offer, code: s.w.code, cta: s.cta.trim() || c.cta, style: s.w.style, finish: s.w.finish, eventInfo: s.w.eventInfo });
      const wiz = { ...s.w, generatedFrom: k, step: RESULT_STEP };
      setW(wiz);
      latest.current = { ...latest.current, content: next, subjects: options, w: wiz, cta: s.cta.trim() || c.cta };
      await persist("draft", plannedDate, { variant });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Mafix kon de e-mail nu niet schrijven. Probeer het opnieuw.");
    } finally {
      setBusy("");
    }
  }

  async function quickEdit(action: ContentEditAction) {
    if (!content.body.trim() || busy) return;
    setBusy("edit");
    setError("");
    try {
      const [result] = await editContentText(action, content.body, "email");
      if (result) {
        setHistory((h) => [...h.slice(-9), content.body]);
        setContent((c) => ({ ...c, body: result }));
        touch();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Aanpassen is niet gelukt. Je tekst is niet gewijzigd.");
    } finally {
      setBusy("");
    }
  }
  // Targeted: only the subject line or only the button text; the body stays as it is.
  async function tweak(kind: "subject" | "button") {
    if (!content.body.trim() || busy) return;
    setBusy("edit");
    setError("");
    try {
      const options = (await editContentText(kind, "Onderwerp: " + content.subject + "\nKnop: " + (cta || "-") + "\n\n" + content.body, "email"))
        .map((x) => x.replace(/^["'“”]+|["'“”]+$/g, "").trim())
        .filter(Boolean);
      if (kind === "subject") {
        setSubjects(subjectChoices(options[0] || content.subject, options.slice(1)));
        if (options[0]) setContent((c) => ({ ...c, subject: options[0].slice(0, 120) }));
      } else setCtaOptions(options.map((x) => x.slice(0, 40)).slice(0, 3));
      touch();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Aanpassen is niet gelukt. Je tekst is niet gewijzigd.");
    } finally {
      setBusy("");
    }
  }
  function undo() {
    const last = history[history.length - 1];
    if (last === undefined) return;
    setContent((c) => ({ ...c, body: last }));
    setHistory((h) => h.slice(0, -1));
    touch();
  }

  // Server check (real accounts): can Mafix send, and how many recipients with recorded opt-in.
  const recordId = record?.id;
  const [showPreview, setShowPreview] = useState(false);
  useEffect(() => {
    if (demo || step !== RESULT_STEP) return;
    let active = true;
    fetch("/api/email/send?" + new URLSearchParams({ campaignId: recordId || "", audience }), { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json().catch(() => null);
        if (active && r.ok && d) setPreflight(d);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [demo, step, audience, recordId]);

  // A Brand Hub photo is stored inline; e-mail programs need a real link, so
  // it goes to the Bibliotheek first (real accounts only).
  async function hostedHero() {
    const src = latest.current.hero;
    if (demo || !isDataImage(src)) return src;
    setBusy("upload");
    const form = new FormData();
    form.append("files", await dataUrlToFile(src));
    form.append("kind", "image");
    const r = await fetch("/api/library/files", { method: "POST", body: form });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.ids?.[0]) throw new Error(d.error || "De afbeelding kon niet worden opgeslagen. Kies een andere afbeelding of verstuur zonder afbeelding.");
    const ref = mediaRef(d.ids[0]);
    setHero(ref);
    latest.current = { ...latest.current, hero: ref };
    return ref;
  }

  function checkContent() {
    const c = latest.current.content;
    if (!c.subject.trim()) return "Kies of schrijf eerst een onderwerpregel.";
    if (!c.body.trim()) return "De e-mail heeft nog geen tekst.";
    if (latest.current.cta.trim() && !/^https:\/\/\S+\.\S+/i.test(withScheme(latest.current.ctaUrl))) return "De knop heeft een link nodig die met https:// begint (stap 5, Afronding). Of maak de knoptekst leeg.";
    return "";
  }

  async function sendTest() {
    setConfirm("");
    const problem = checkContent();
    if (problem) return setError(problem);
    setError("");
    setMessage("");
    try {
      await hostedHero();
      setBusy("test");
      const savedRecord = await persist(record?.status && record.status !== "draft" ? record.status : "draft", record?.date ?? plannedDate);
      if (!savedRecord) throw new Error("Opslaan is niet gelukt. Probeer het opnieuw.");
      const r = await fetch("/api/email/send", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ campaignId: savedRecord.id, mode: "test", confirm: true }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "De testmail kon niet worden verstuurd.");
      setMessage(`Testmail verstuurd naar ${d.to}. Kijk ook even in je map met reclame of spam.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "De testmail kon niet worden verstuurd.");
    } finally {
      setBusy("");
    }
  }

  async function sendNow() {
    setConfirm("");
    const problem = checkContent();
    if (problem) return setError(problem);
    if (!recipientCount) return setError("Er is nog niemand met opt-in in deze groep. Kies bij stap 2 een andere groep.");
    setError("");
    try {
      await hostedHero();
      setBusy("send");
      const savedRecord = await persist("approved", "");
      if (!savedRecord) throw new Error("Opslaan is niet gelukt. Er is niets verstuurd.");
      const r = await fetch("/api/email/send", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ campaignId: savedRecord.id, mode: "send", confirm: true }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error((d.error || "Versturen is niet gelukt.") + " Je e-mail staat bewaard als goedgekeurd concept.");
      latest.current.done = "sent";
      setDone("sent");
      setDoneInfo(d.status === "partial" ? `Verstuurd naar ${d.sent} van ${d.recipients} ontvangers. Een deel is niet gelukt; de cijfers staan in het overzicht.` : `Verstuurd naar ${d.sent} ${d.sent === 1 ? "ontvanger" : "ontvangers"}.`);
      window.dispatchEvent(new Event("mafix:workspace-reload"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Versturen is niet gelukt.");
    } finally {
      setBusy("");
    }
  }

  async function schedule() {
    const problem = checkContent();
    if (problem) return setError(problem);
    if (!scheduleAt || !Number.isFinite(new Date(scheduleAt).getTime()) || new Date(scheduleAt).getTime() <= Date.now()) return setError("Kies een moment in de toekomst.");
    if (!recipientCount) return setError("Er is nog niemand met opt-in in deze groep. Kies bij stap 2 een andere groep, of bewaar de e-mail als concept.");
    setError("");
    try {
      await hostedHero();
      setBusy("schedule");
      window.clearTimeout(timer.current);
      const savedRecord = await persist("scheduled", scheduleAt);
      if (!savedRecord) throw new Error("Inplannen is niet gelukt. Probeer het opnieuw.");
      latest.current.done = "scheduled";
      setDone("scheduled");
      setDoneInfo(`Ingepland voor ${fmtDate(scheduleAt)}. Je ziet hem ook in de kalender. Mafix verstuurt hem op dat moment als je automatisch versturen hebt aangezet bij Automatisering; anders vraagt Mafix je om te bevestigen.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Inplannen is niet gelukt.");
    } finally {
      setBusy("");
    }
  }

  async function saveDraft() {
    window.clearTimeout(timer.current);
    if (!w.type) return setError("Kies eerst wat voor e-mail je wilt sturen.");
    if (await persist("draft")) {
      latest.current.done = "draft";
      setDone("draft");
      setDoneInfo("Je e-mail staat bij “Wacht op goedkeuring”. Je kunt hem later afmaken.");
    }
  }

  function restart() {
    window.clearTimeout(timer.current);
    onRestart();
  }

  // ------------------------------------------------------------ rendering
  if (!ready) return <p className="pw-loading">Laden…</p>;

  if (record?.status === "sent" && !done)
    return (
      <section className="pw ew ew-wide" aria-labelledby="ew-title">
        <h1 id="ew-title">{record.title}</h1>
        <p className="pw-lead">
          {record.delivery ? `Verstuurd op ${fmtDate(record.delivery.sentAt)} naar ${record.delivery.recipients} ${record.delivery.recipients === 1 ? "ontvanger" : "ontvangers"}.` : "Deze e-mail staat op verstuurd door een eerdere simulatie; er is niets echt verzonden."}
        </p>
        <SendPanel campaign={record} />
        <MailPreview profile={profile} content={record} cta={record.cta} hero={record.hero} device={device} setDevice={setDevice} />
        <div className="pw-done-links">
          <Link className="pw-secondary" href="/email">
            Naar het overzicht
          </Link>
          <button type="button" className="pw-next" onClick={restart}>
            Nieuwe e-mail maken
          </button>
        </div>
      </section>
    );

  if (done)
    return (
      <section className="pw pw-done" aria-live="polite">
        <span className="pw-done-icon" aria-hidden="true">
          <Check size={28} />
        </span>
        <h1>{done === "sent" ? "Je e-mail is verstuurd" : done === "scheduled" ? "Je e-mail is ingepland" : "Opgeslagen als concept"}</h1>
        <p className="pw-lead">{doneInfo}</p>
        <div className="pw-done-links">
          <Link className="pw-secondary" href={done === "scheduled" ? "/calendar" : "/email"}>
            {done === "scheduled" ? "Bekijk de kalender" : "Naar het overzicht"}
          </Link>
          <button type="button" className="pw-next" onClick={restart}>
            Nieuwe e-mail maken
          </button>
        </div>
      </section>
    );

  const chosenParts = splitAudience(audience);
  const everyone = audienceFilter(audience) === null;
  const segmentsList = options.filter((o) => o.kind !== "tag");
  const tagList = options.filter((o) => o.kind === "tag");
  const brandMedia = (profile.media || []).slice(0, 3);
  const working = busy === "send" || busy === "schedule" || busy === "test" || busy === "upload";

  return (
    <>
      {fromCalendar && <PlanningNotice action="Versturen" dateTime={scheduleAt} returnDate={returnDate} existing={!!initial} />}
      <section className={"pw ew" + (step === RESULT_STEP ? " ew-wide" : "")} aria-labelledby="ew-title">
        <div className="pw-top">
          <div className="pw-progress" role="progressbar" aria-valuemin={1} aria-valuemax={5} aria-valuenow={Math.min(step, 5)} aria-label={step === RESULT_STEP ? "Alle 5 stappen gedaan" : `Stap ${step} van 5`}>
            <i style={{ width: (Math.min(step, 5) / 5) * 100 + "%" }} />
          </div>
          <p className="pw-stepnr">
            {step === RESULT_STEP ? <>Klaar · Controleren en versturen</> : <>Stap {step} van 5 · {WIZARD_STEPS[step - 1]}</>}
            <span className="pw-saved" aria-live="polite">
              {saved === "saving" ? "Opslaan…" : saved === "saved" && w.type ? (record?.status === "scheduled" ? "Ingepland" : record?.status === "approved" ? "Goedgekeurd" : "Concept opgeslagen") : ""}
            </span>
          </p>
        </div>
        <h1 id="ew-title">{STEP_TITLE[step - 1]}</h1>
        <p className="pw-lead">{STEP_LEAD[step - 1]}</p>

        {step === 1 && (
          <div className="pw-choices ew-types" role="radiogroup" aria-label="Soort e-mail">
            {EMAIL_TYPES.map((t) => {
              const Icon = TYPE_ICON[t.id];
              return (
                <button key={t.id} type="button" role="radio" aria-checked={w.type === t.id} className="pw-card" onClick={() => chooseType(t.id)}>
                  <Icon size={22} aria-hidden="true" />
                  <strong>{t.label}</strong>
                  <span>{t.hint}</span>
                </button>
              );
            })}
          </div>
        )}

        {step === 2 && (
          <div className="ew-audience">
            <div className="ew-count" aria-live="polite">
              <Users size={20} aria-hidden="true" />
              <p>
                <span>
                  <strong>
                    {counts.optIn} {counts.optIn === 1 ? "ontvanger" : "ontvangers"}
                  </strong>{" "}
                  met opt-in in {audienceLabel(audience)}
                </span>
                {counts.withoutOptIn > 0 && (
                  <small>
                    {counts.withoutOptIn} {counts.withoutOptIn === 1 ? "contact gaf" : "contacten gaven"} geen toestemming via een aanmeldformulier en {counts.withoutOptIn === 1 ? "krijgt" : "krijgen"} deze e-mail niet.
                  </small>
                )}
                {!initial && initialAudience && audience === initialAudience && <small>Doelgroep overgenomen uit Contacten. Je kunt de keuze hieronder nog aanpassen.</small>}
              </p>
            </div>
            {counts.optIn === 0 && (
              <p className="ew-note">
                Nog niemand in deze groep heeft zich aangemeld. Je kunt de e-mail wel maken en bewaren; versturen kan zodra er mensen met opt-in zijn. Tip: zet een <Link href="/contacten">aanmeldformulier</Link> op je website.
              </p>
            )}
            <fieldset className="ew-options">
              <legend>Segmenten</legend>
              {segmentsList.map((o) => {
                const on = chosenParts.includes(o.id) || (o.id === "Alle contacten" && everyone);
                return (
                  <button
                    key={o.id}
                    type="button"
                    aria-pressed={on}
                    className="ew-option"
                    onClick={() => {
                      setAudience(toggleAudience(audience, o.id));
                      touch();
                    }}
                  >
                    <span>
                      <strong>{o.label}</strong>
                      <small>{o.hint}</small>
                    </span>
                    <em>{o.optIn} met opt-in</em>
                  </button>
                );
              })}
            </fieldset>
            {tagList.length > 0 && (
              <fieldset className="ew-options">
                <legend>Tags</legend>
                {tagList.map((o) => {
                  const on = chosenParts.includes(o.id);
                  return (
                    <button
                      key={o.id}
                      type="button"
                      aria-pressed={on}
                      className="ew-option"
                      onClick={() => {
                        setAudience(toggleAudience(audience, o.id));
                        touch();
                      }}
                    >
                      <span>
                        <strong>
                          <Tag size={13} aria-hidden="true" /> {o.label}
                        </strong>
                      </span>
                      <em>{o.optIn} met opt-in</em>
                    </button>
                  );
                })}
              </fieldset>
            )}
            <p className="ew-hint">
              Je kunt meerdere groepen kiezen. Segmenten en tags beheer je in <Link href="/contacten">Contacten</Link>.
            </p>
          </div>
        )}

        {step === 3 && (
          <div className="pw-form">
            <label className="pw-field">
              <span className="sr-only">Waar gaat je e-mail over?</span>
              <textarea
                rows={4}
                maxLength={1500}
                value={topic}
                placeholder={type?.example || "Bijv. onze nieuwe winterkaart"}
                onChange={(e) => change(setTopic)(e.target.value)}
              />
            </label>
            <div className="ew-ideas-bar">
              <button type="button" className="pw-secondary" disabled={!!busy} onClick={() => void loadIdeas()} aria-busy={busy === "ideas"}>
                {busy === "ideas" ? <Loader2 className="pw-spin" size={18} aria-hidden="true" /> : <Lightbulb size={18} aria-hidden="true" />}
                {busy === "ideas" ? "Ideeën bedenken…" : ideas.length ? "Andere ideeën" : "Geef me ideeën"}
              </button>
              <small>Op basis van je soort e-mail, je Brand Hub, het seizoen en komende feestdagen.</small>
            </div>
            {ideasNote && <p className="ew-hint">{ideasNote}</p>}
            {ideas.length > 0 && (
              <ul className="ew-ideas" aria-label="Ideeën">
                {ideas.map((i) => (
                  <li key={i.title}>
                    <button
                      type="button"
                      className="pw-variant"
                      aria-checked={topic === i.title}
                      role="radio"
                      onClick={() => {
                        setTopic(i.title);
                        touch();
                      }}
                    >
                      <strong>{i.title}</strong>
                      {i.note && <span>{i.note}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="ew-hint">
              {w.manual ? (
                <>
                  Je schrijft de tekst zelf, na de laatste stap.{" "}
                  <button type="button" className="ew-inline" onClick={() => updateW({ manual: false })}>
                    Toch Mafix laten schrijven
                  </button>
                </>
              ) : (
                <>
                  Mafix schrijft de e-mail pas als je na de laatste stap op “Genereer e-mail” klikt. Prijzen en acties verzint Mafix niet.{" "}
                  <button type="button" className="ew-inline" onClick={() => updateW({ manual: true })}>
                    Liever zelf schrijven?
                  </button>
                </>
              )}
            </p>
          </div>
        )}

        {step === 3 && (
          <div className="pw-form ew-details">
            {fields.event && (
              <label className="pw-field">
                Wanneer en waar
                <input value={w.eventInfo || ""} maxLength={300} placeholder="Bijv. 14 december, 15.00 uur, in onze winkel" onChange={(e) => updateW({ eventInfo: e.target.value })} />
              </label>
            )}
            {fields.product && (
            <label className="pw-field">
              Product of dienst
              <select value={w.product} onChange={(e) => updateW({ product: e.target.value })}>
                <option value="">Mafix kiest zelf (of geen)</option>
                {products.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
              {!products.length && (
                <small>
                  Voeg je producten toe in de <Link href="/brand-hub">Brand Hub</Link>, dan kun je ze hier kiezen.
                </small>
              )}
            </label>
            )}
            {(fields.offer || fields.code) && (
            <div className="ew-row">
              {fields.offer && (
              <label className="pw-field">
                Aanbieding
                <input value={w.offer} maxLength={300} list="ew-offers" placeholder="Bijv. 2 halen, 1 betalen" onChange={(e) => updateW({ offer: e.target.value })} />
                <datalist id="ew-offers">
                  {offers.map((o) => (
                    <option key={o} value={o} />
                  ))}
                </datalist>
              </label>
              )}
              {fields.code && (
              <label className="pw-field">
                Kortingscode
                <input value={w.code} maxLength={40} placeholder="Bijv. WINTER10" autoCapitalize="characters" onChange={(e) => updateW({ code: e.target.value.replace(/\s+/g, "") })} />
              </label>
              )}
            </div>
            )}
            {(fields.offer || fields.code) && <p className="ew-hint">Vul een aanbieding of code alleen in als je die echt hebt. Mafix verzint er nooit zelf een.</p>}

            <fieldset className="ew-image">
              <legend>Afbeelding</legend>
              <div className="ew-image-current">
                {hero ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={hero} alt="Gekozen afbeelding" />
                ) : (
                  <span className="ew-noimg">
                    <ImageOff size={22} aria-hidden="true" />
                    Geen afbeelding
                  </span>
                )}
              </div>
              <div className="ew-image-choices">
                {brandMedia.map((src, i) => (
                  <button
                    key={i}
                    type="button"
                    className={"pw-lib-item" + (hero === src ? " is-on" : "")}
                    aria-pressed={hero === src}
                    onClick={() => {
                      setHero(src);
                      updateW({ image: "brand" });
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt="" />
                    Brand Hub-foto {i + 1}
                  </button>
                ))}
              </div>
              <div className="pw-chips">
                <button type="button" className="pw-chip" disabled={!!busy} onClick={() => setPickerOpen(true)}>
                  <ImageIcon size={15} aria-hidden="true" /> Kies uit Bibliotheek
                </button>
                <button type="button" className="pw-chip" disabled={!!busy} onClick={() => void makeImage()} aria-busy={busy === "image"}>
                  {busy === "image" ? <Loader2 className="pw-spin" size={15} aria-hidden="true" /> : <Wand2 size={15} aria-hidden="true" />}
                  {busy === "image" ? "Mafix maakt je afbeelding…" : "Laat Mafix een afbeelding maken"}
                </button>
                {hero && (
                  <button
                    type="button"
                    className="pw-chip"
                    disabled={!!busy}
                    onClick={() => {
                      setHero("");
                      updateW({ image: "none" });
                    }}
                  >
                    Geen afbeelding
                  </button>
                )}
              </div>
              <small className="ew-hint">Een AI-afbeelding gebruikt AI-credits en duurt ongeveer een halve minuut.</small>
            </fieldset>
            <LibraryPicker
              open={pickerOpen}
              max={1}
              onClose={() => setPickerOpen(false)}
              onPick={(images) => {
                if (!images[0]) return;
                setHero(images[0]);
                updateW({ image: "library" });
              }}
            />
          </div>
        )}

        {step === 4 && (
          <div className="pw-form ew-style">
            <fieldset className="ew-group">
              <legend>Toon</legend>
              <div className="pw-chips" role="radiogroup" aria-label="Toon">
                {EMAIL_TONES.map((t) => (
                  <button key={t.id} type="button" role="radio" aria-checked={style.tone === t.id} className="pw-chip" onClick={() => setStyle({ tone: t.id })}>
                    {t.label}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset className="ew-group">
              <legend>Lengte</legend>
              <div className="pw-chips" role="radiogroup" aria-label="Lengte">
                {EMAIL_LENGTHS.map((l) => (
                  <button key={l.id} type="button" role="radio" aria-checked={style.length === l.id} className="pw-chip" onClick={() => setStyle({ length: l.id })}>
                    {l.label} <small>· {l.hint}</small>
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="ew-row">
              <fieldset className="ew-group">
                <legend>Taal</legend>
                <div className="pw-chips" role="radiogroup" aria-label="Taal">
                  {(["nl", "en"] as const).map((l) => (
                    <button key={l} type="button" role="radio" aria-checked={style.language === l} className="pw-chip" onClick={() => setStyle({ language: l })}>
                      {LANG_LABEL[l]}
                    </button>
                  ))}
                </div>
              </fieldset>
              <fieldset className="ew-group">
                <legend>Aanspreekvorm</legend>
                <div className="pw-chips" role="radiogroup" aria-label="Aanspreekvorm">
                  {(["je", "u"] as const).map((a) => (
                    <button key={a} type="button" role="radio" aria-checked={style.address === a} className="pw-chip" onClick={() => setStyle({ address: a })}>
                      {a === "je" ? "Je en jij" : "U"}
                    </button>
                  ))}
                </div>
              </fieldset>
            </div>
            <fieldset className="ew-group">
              <legend>Emoji</legend>
              <div className="pw-chips" role="radiogroup" aria-label="Emoji">
                {(["geen", "weinig"] as const).map((e) => (
                  <button key={e} type="button" role="radio" aria-checked={style.emoji === e} className="pw-chip" onClick={() => setStyle({ emoji: e })}>
                    {e === "geen" ? "Geen emoji" : "Een paar emoji"}
                  </button>
                ))}
              </div>
            </fieldset>
            <p className="ew-hint">
              {profile.voice?.trim() ? <>Je merkstem in de Brand Hub: “{profile.voice.trim().slice(0, 120)}”.</> : <>Nog geen merkstem in je <Link href="/brand-hub">Brand Hub</Link>; Mafix begint met vriendelijk en je-vorm.</>}
            </p>
          </div>
        )}

        {step === 5 && (
          <div className="pw-form ew-finish">
            <div className="ew-row">
              <label className="pw-field">
                Knoptekst
                <input value={cta} maxLength={40} placeholder={type?.cta} onChange={(e) => change(setCta)(e.target.value)} />
              </label>
              <label className="pw-field">
                Link van de knop
                <input type="url" inputMode="url" value={ctaUrl} placeholder="https://jouwwebsite.nl" onChange={(e) => change(setCtaUrl)(e.target.value)} onBlur={() => setCtaUrl(withScheme(ctaUrl))} />
              </label>
            </div>
            <div className="ew-row">
              <label className="pw-field">
                Contactgegevens <small>Optioneel</small>
                <input value={finish.contact} maxLength={200} placeholder={profile.phone ? "Bijv. bel ons op " + profile.phone : "Bijv. telefoon of e-mailadres"} onChange={(e) => setFinish({ contact: e.target.value })} />
              </label>
              <label className="pw-field">
                Deadline <small>Optioneel</small>
                <input type="date" value={finish.deadline} onChange={(e) => setFinish({ deadline: e.target.value })} />
              </label>
            </div>
            <label className="pw-field">
              Afzender
              <input value={finish.sender} maxLength={80} placeholder={profile.name || "Je bedrijfsnaam"} onChange={(e) => setFinish({ sender: e.target.value })} />
            </label>
            <label className="pw-field">
              Extra instructies <small>Optioneel</small>
              <textarea rows={3} maxLength={600} value={finish.extra} placeholder="Bijv. noem dat we op zondag ook open zijn" onChange={(e) => setFinish({ extra: e.target.value })} />
            </label>
            <section className="ew-summary" aria-labelledby="ew-summary-title">
              <h2 id="ew-summary-title">Samenvatting</h2>
              <dl>
                <dt>Doel</dt>
                <dd>{type?.label || "Nog niet gekozen"}</dd>
                <dt>Doelgroep</dt>
                <dd>
                  {audienceLabel(audience)} · {counts.optIn} met opt-in
                </dd>
                <dt>Inhoud</dt>
                <dd>{[topic.trim() || "Nog niets ingevuld", fields.event && w.eventInfo?.trim(), fields.product && w.product, fields.offer && w.offer.trim(), fields.code && w.code.trim() && "code " + w.code.trim()].filter(Boolean).join(" · ")}</dd>
                <dt>Schrijfstijl</dt>
                <dd>{[EMAIL_TONES.find((t) => t.id === style.tone)?.label, EMAIL_LENGTHS.find((l) => l.id === style.length)?.label.toLowerCase(), LANG_LABEL[style.language], style.address === "u" ? "u-vorm" : "je-vorm", style.emoji === "geen" ? "geen emoji" : "een paar emoji"].join(", ")}</dd>
                <dt>Afronding</dt>
                <dd>{[cta.trim() ? "knop “" + cta.trim() + "”" : "geen knop", finish.deadline && "deadline " + niceDate(finish.deadline), finish.contact.trim() && "met contactgegevens", "afzender " + (finish.sender.trim() || profile.name || "je bedrijf")].filter(Boolean).join(" · ")}</dd>
              </dl>
            </section>
            {!w.manual && <p className="ew-hint">Mafix schrijft je e-mail in één keer; dat telt mee voor je AI-gebruik. Daarna kun je alles nog aanpassen. Er wordt niets verstuurd tot je dat zelf bevestigt.</p>}
          </div>
        )}

        {step === RESULT_STEP &&
          (busy === "generate" && !content.body.trim() ? (
            <div className="pw-generating" role="status">
              <Loader2 className="pw-spin" size={22} aria-hidden="true" />
              Mafix schrijft je e-mail…
            </div>
          ) : (
            <>
              {/* Phones: text and example take turns. */}
              <div className="ew-switch mb-only" role="group" aria-label="Weergave">
                <button type="button" aria-pressed={!showPreview} onClick={() => setShowPreview(false)}>
                  <PenLine size={16} aria-hidden="true" /> Bewerken
                </button>
                <button type="button" aria-pressed={showPreview} onClick={() => setShowPreview(true)}>
                  <Eye size={16} aria-hidden="true" /> Voorbeeld
                </button>
              </div>
              <div className={"ew-review" + (showPreview ? " is-preview" : "")}>
                <div className="ew-edit">
                  {warnings.length > 0 && (
                    <p className="ew-note" role="status">
                      Controleer dit voor je verstuurt: de tekst noemt {warnings.map((x) => "“" + x + "”").join(", ")}, wat je niet zelf hebt opgegeven. Klopt het niet, pas de tekst dan aan.
                    </p>
                  )}
                  {stale && !w.manual && (
                    <p className="ew-note">
                      Je hebt in een eerdere stap iets aangepast.{" "}
                      <button type="button" className="ew-inline" disabled={!!busy} onClick={() => void generate()}>
                        Laat Mafix de tekst opnieuw schrijven
                      </button>
                    </p>
                  )}
                  {subjects.length > 1 && (
                    <fieldset className="ew-subjects">
                      <legend>Kies een onderwerpregel</legend>
                      {subjects.map((s) => (
                        <button
                          key={s}
                          type="button"
                          role="radio"
                          aria-checked={content.subject === s}
                          className="pw-variant"
                          onClick={() => {
                            setContent((c) => ({ ...c, subject: s }));
                            touch();
                          }}
                        >
                          {s}
                        </button>
                      ))}
                    </fieldset>
                  )}
                  <label className="pw-field">
                    {subjects.length > 1 ? "Of pas de onderwerpregel aan" : "Onderwerpregel"}
                    <input value={content.subject} maxLength={120} onChange={(e) => change(setContent)({ ...content, subject: e.target.value })} />
                  </label>
                  <label className="pw-field">
                    Preheader <small>De korte tekst naast het onderwerp in de inbox.</small>
                    <input value={content.preview} maxLength={150} onChange={(e) => change(setContent)({ ...content, preview: e.target.value })} />
                  </label>
                  <label className="pw-field">
                    Tekst van je e-mail
                    <textarea rows={12} maxLength={10000} value={content.body} placeholder={w.manual ? "Schrijf hier je e-mail. Begin met een begroeting, bijvoorbeeld: Hoi [voornaam]," : ""} onChange={(e) => change(setContent)({ ...content, body: e.target.value })} />
                  </label>
                  <div className="pw-chips" role="toolbar" aria-label="Tekst aanpassen met Mafix">
                    <button type="button" className="pw-chip" disabled={!!busy || !content.body.trim()} onClick={() => void tweak("subject")}>
                      Alleen onderwerp
                    </button>
                    <button type="button" className="pw-chip" disabled={!!busy || !content.body.trim()} onClick={() => void tweak("button")}>
                      Alleen knoptekst
                    </button>
                    {QUICK_EDITS.map(([action, label]) => (
                      <button key={action} type="button" className="pw-chip" disabled={!!busy || !content.body.trim()} onClick={() => void quickEdit(action)}>
                        {label}
                      </button>
                    ))}
                    {history.length > 0 && (
                      <button type="button" className="pw-chip" disabled={!!busy} onClick={undo}>
                        <Undo2 size={14} aria-hidden="true" /> Ongedaan maken
                      </button>
                    )}
                    <button type="button" className="pw-chip" disabled={!!busy} onClick={() => void generate()} aria-busy={busy === "generate"}>
                      {busy === "generate" ? <Loader2 className="pw-spin" size={14} aria-hidden="true" /> : <RefreshCw size={14} aria-hidden="true" />}
                      {content.body.trim() ? "Opnieuw schrijven" : "Laat Mafix schrijven"}
                    </button>
                  </div>
                  {ctaOptions.length > 0 && (
                    <fieldset className="ew-subjects">
                      <legend>Kies een knoptekst</legend>
                      {ctaOptions.map((o) => (
                        <button
                          key={o}
                          type="button"
                          role="radio"
                          aria-checked={cta === o}
                          className="pw-variant"
                          onClick={() => {
                            setCta(o);
                            touch();
                          }}
                        >
                          {o}
                        </button>
                      ))}
                    </fieldset>
                  )}
                  {busy === "edit" && (
                    <p className="ew-hint" role="status">
                      Mafix past je tekst aan…
                    </p>
                  )}
                  <p className="ew-lock">
                    <Lock size={14} aria-hidden="true" /> Onderaan elke e-mail zet Mafix automatisch een afmeldlink. Die is verplicht en kun je niet weghalen. Afmeldingen verwerkt Mafix vanzelf in Contacten.
                  </p>
                </div>
                <MailPreview profile={profile} content={content} cta={cta} hero={hero} device={device} setDevice={setDevice} />
              </div>

              <div className="ew-send">
                <p className="ew-to">
                  <Users size={16} aria-hidden="true" />
                  <span>
                    Naar <strong>{audienceLabel(audience)}</strong>: {recipientCount} {recipientCount === 1 ? "ontvanger" : "ontvangers"} met opt-in.
                  </span>
                </p>
                <div className="ew-test">
                  <button type="button" className="pw-secondary" disabled={demo || !!busy || (!!preflight && !preflight.capability.testReady)} onClick={() => setConfirm("test")}>
                    {busy === "test" ? <Loader2 className="pw-spin" size={18} aria-hidden="true" /> : <MailCheck size={18} aria-hidden="true" />}
                    Stuur testmail naar mezelf
                  </button>
                  {demo ? <small>Testmails werken met een echt account.</small> : preflight && !preflight.capability.testReady && <small>{preflight.capability.message}</small>}
                </div>
                <div className="pw-actions">
                  <button type="button" className="pw-next" disabled={demo || !!busy || !recipientCount || (!!preflight && !preflight.capability.ready)} onClick={() => setConfirm("send")}>
                    {busy === "send" || busy === "upload" ? <Loader2 className="pw-spin" size={18} aria-hidden="true" /> : <Send size={18} aria-hidden="true" />}
                    Nu versturen
                  </button>
                  {demo ? (
                    <small className="ew-hint">In de testmodus verstuurt Mafix niets. Inplannen en bewaren kan wel.</small>
                  ) : (
                    preflight &&
                    !preflight.capability.ready && <small className="ew-hint">{preflight.capability.message} Inplannen en bewaren kan wel.</small>
                  )}
                  <div className="pw-schedule">
                    <label className="pw-field">
                      Of plan in op
                      <input type="datetime-local" value={scheduleAt} onChange={(e) => setScheduleAt(e.target.value)} />
                    </label>
                    <button type="button" className="pw-secondary" disabled={!!busy} onClick={() => void schedule()}>
                      {busy === "schedule" ? <Loader2 className="pw-spin" size={18} aria-hidden="true" /> : <CalendarClock size={18} aria-hidden="true" />} Inplannen
                    </button>
                  </div>
                  <p className="ew-hint ew-suggest">
                    <Sparkles size={14} aria-hidden="true" />
                    <span>
                      Voorstel: {suggestion.label}. {suggestion.reason}
                      {scheduleAt !== suggestion.value && (
                        <>
                          {" "}
                          <button type="button" className="ew-inline" onClick={() => setScheduleAt(suggestion.value)}>
                            Gebruik dit moment
                          </button>
                        </>
                      )}
                    </span>
                  </p>
                  <button type="button" className="pw-link" disabled={!!busy} onClick={() => void saveDraft()}>
                    <FileText size={15} aria-hidden="true" /> Opslaan als concept
                  </button>
                </div>
                {working && (
                  <p className="ew-hint" role="status">
                    {busy === "upload" ? "Afbeelding klaarzetten…" : busy === "test" ? "Testmail versturen…" : busy === "send" ? "Versturen…" : "Inplannen…"}
                  </p>
                )}
                {message && (
                  <p className="ew-message" role="status">
                    {message}
                  </p>
                )}
              </div>
            </>
          ))}

        {error && (
          <p className="pw-error" role="alert">
            {error}
          </p>
        )}

        <div className="pw-nav">
          {step > 1 ? (
            <button type="button" className="pw-back" disabled={working} onClick={() => go(step - 1)}>
              <ArrowLeft size={18} aria-hidden="true" /> Vorige
            </button>
          ) : (
            <span />
          )}
          {step < RESULT_STEP && (
            <button type="button" className="pw-next" disabled={!!busy && busy !== "ideas"} onClick={() => go(step + 1)}>
              {step === 5 ? (w.manual ? "Naar je e-mail" : content.body.trim() ? "Naar je e-mail" : "Genereer e-mail") : "Volgende"} {step === 5 && !w.manual && !content.body.trim() ? <Sparkles size={18} aria-hidden="true" /> : <ArrowRight size={18} aria-hidden="true" />}
            </button>
          )}
        </div>

        <ConfirmDialog
          open={!!confirm}
          onClose={() => setConfirm("")}
          title={confirm === "send" ? "E-mail nu versturen?" : "Testmail versturen?"}
          confirmLabel={confirm === "send" ? `Versturen naar ${recipientCount}` : "Testmail versturen"}
          onConfirm={() => void (confirm === "send" ? sendNow() : sendTest())}
        >
          {confirm === "send"
            ? `“${content.subject}” gaat nu naar ${recipientCount} ${recipientCount === 1 ? "ontvanger" : "ontvangers"} met opt-in in ${audienceLabel(audience)}. Iedere e-mail bevat een afmeldlink. Versturen kun je niet terugdraaien.`
            : "Mafix stuurt één testmail naar het e-mailadres van je eigen account. Klanten ontvangen niets."}
        </ConfirmDialog>
      </section>
    </>
  );
}

/** Inbox line and letter, as close to the real e-mail as possible (desktop or phone width). */
function MailPreview({
  profile,
  content,
  cta,
  hero,
  device,
  setDevice,
}: {
  profile: { name?: string; logo?: string; address?: string; postalCode?: string; city?: string };
  content: { subject: string; preview: string; body: string };
  cta: string;
  hero: string;
  device: "desktop" | "mobile";
  setDevice: (d: "desktop" | "mobile") => void;
}) {
  const name = profile.name || "Jouw bedrijf";
  const address = [profile.address, profile.postalCode, profile.city].filter(Boolean).join(", ");
  return (
    <aside className="ew-preview" aria-label="Voorbeeld van je e-mail">
      <div className="cs-preview-head">
        <p className="ew-preview-label">Zo ziet je e-mail eruit</p>
        <div className="cs-device" role="group" aria-label="Formaat voorbeeld">
          <button type="button" aria-label="Computer" aria-pressed={device === "desktop"} onClick={() => setDevice("desktop")}>
            <Monitor size={14} />
          </button>
          <button type="button" aria-label="Mobiel" aria-pressed={device === "mobile"} onClick={() => setDevice("mobile")}>
            <Smartphone size={14} />
          </button>
        </div>
      </div>
      <div className={"em-mail" + (device === "mobile" ? " is-mobile" : "")}>
        <div className="em-envelope">
          <span className="em-from">{name}</span>
          <strong>{content.subject || "Je onderwerpregel"}</strong>
          <span className="em-snippet">{content.preview || "De voorbeeldtekst verschijnt hier."}</span>
        </div>
        <article className="em-letter">
          {profile.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="em-logo" src={profile.logo} alt={name} />
          ) : (
            <div className="em-brand">{name}</div>
          )}
          {hero && (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="em-hero" src={hero} alt="" />
          )}
          <div className="em-body">{content.body || "De tekst van je e-mail verschijnt hier."}</div>
          {cta.trim() && <span className="em-cta">{cta}</span>}
          <footer className="ew-mail-footer">
            <span>
              {name}
              {address ? " · " + address : ""}
            </span>
            <span>Je ontvangt deze e-mail omdat je je hebt ingeschreven voor de nieuwsbrief van {name}.</span>
            <span className="ew-unsub">Afmelden</span>
          </footer>
        </article>
      </div>
    </aside>
  );
}
