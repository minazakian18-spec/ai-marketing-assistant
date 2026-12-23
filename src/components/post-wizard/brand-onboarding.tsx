"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { showOnPhone } from "@/components/mobile/use-mobile";
import { usePanel } from "@/components/mobile/use-panel";
import { useWorkspace } from "@/components/workspace-provider";
import { AUDIENCE_CHIPS, BUSINESS_TYPES } from "@/lib/post-wizard";
import { TONE_PRESETS, strategyOf, voiceOf } from "@/lib/brand-strategy";

// First use of the post flow: a short brand profile in 4 steps. It writes to
// the Brand Hub fields (name, type, audience, tone, opening hours, address,
// specialties, words to avoid), so everything stays editable in Brand Hub.
const STEPS = ["Je zaak", "Doelgroep", "Toon", "Vaste info"];

export function BrandOnboarding({ onDone }: { onDone: () => void }) {
  const { data, save } = useWorkspace();
  const p = data.profile;
  const [step, setStep] = useState(0);
  const [form, setForm] = useState({
    name: p.name || "",
    businessType: p.businessType || "",
    audience: (p.audience || "").split(",").map((s) => s.trim()).filter((s) => AUDIENCE_CHIPS.includes(s)),
    audienceOther: (p.audience || "").split(",").map((s) => s.trim()).filter((s) => s && !AUDIENCE_CHIPS.includes(s)).join(", "),
    tone: strategyOf(p).tonePreset || "",
    openingHours: p.openingHours || "",
    address: p.address || "",
    products: p.products || "",
    avoid: voiceOf(p).avoidWords || "",
  });
  const [error, setError] = useState("");
  // Phone: Back goes one step back and keeps what was typed.
  usePanel(step, () => setStep(step - 1), false);
  const top = useRef<HTMLElement>(null);
  // On a phone every step starts at its question, not halfway the page.
  useEffect(() => {
    if (step > 0) showOnPhone(top.current);
  }, [step]);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  function next() {
    setError("");
    if (step === 0 && (!form.name.trim() || !form.businessType)) return setError("Vul de naam in en kies het type zaak.");
    if (step === 2 && !form.tone) return setError("Kies de tekst die het meest als jij klinkt.");
    if (step < STEPS.length - 1) return setStep(step + 1);
    void finish();
  }

  async function finish() {
    const tone = TONE_PRESETS.find((t) => t.id === form.tone);
    const audience = [...form.audience, ...form.audienceOther.split(",").map((s) => s.trim()).filter(Boolean)].join(", ");
    const profile = {
      ...p,
      name: form.name.trim(),
      businessType: form.businessType,
      industry: p.industry || BUSINESS_TYPES.find((b) => b.id === form.businessType)?.label || "",
      audience,
      openingHours: form.openingHours.trim(),
      address: form.address.trim(),
      products: form.products.trim(),
      voice: tone?.voice || p.voice,
      strategy: { ...strategyOf(p), tonePreset: tone?.id },
      brandVoice: { ...voiceOf(p), avoidWords: form.avoid.trim(), formality: tone?.formality || voiceOf(p).formality, emojiUsage: tone?.emoji || voiceOf(p).emojiUsage },
    };
    if (await save({ ...data, profile: profile as typeof p }, "Je merkprofiel is opgeslagen")) {
      showOnPhone(top.current);
      onDone();
    }
    else setError("Opslaan is niet gelukt. Probeer het opnieuw.");
  }

  return (
    <section ref={top} className="pw" aria-labelledby="pw-onb-title">
      <div className="pw-progress" aria-hidden="true">
        <i style={{ width: ((step + 1) / STEPS.length) * 100 + "%" }} />
      </div>
      <p className="pw-stepnr">
        Merkprofiel · stap {step + 1} van {STEPS.length}
      </p>
      {step === 0 && (
        <>
          <h1 id="pw-onb-title">Hoe heet je zaak?</h1>
          <p className="pw-lead">Eenmalig. Daarna schrijft Mafix elke post in jouw stijl.</p>
          <label className="pw-field">
            Naam van je zaak
            <input value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="Bijv. Telepizza Amstelveen" autoFocus />
          </label>
          <div className="pw-choices pw-choices-4" role="radiogroup" aria-label="Type zaak">
            {BUSINESS_TYPES.map((b) => (
              <button key={b.id} type="button" role="radio" aria-checked={form.businessType === b.id} className="pw-choice" onClick={() => {
                  set({ businessType: b.id });
                  if (form.name.trim()) window.setTimeout(() => setStep(1), 250);
                }}>
                {b.label}
              </button>
            ))}
          </div>
        </>
      )}
      {step === 1 && (
        <>
          <h1 id="pw-onb-title">Voor wie maak je het?</h1>
          <p className="pw-lead">Tik alles aan wat past.</p>
          <div className="pw-chips">
            {AUDIENCE_CHIPS.map((c) => {
              const on = form.audience.includes(c);
              return (
                <button key={c} type="button" aria-pressed={on} className="pw-chip" onClick={() => set({ audience: on ? form.audience.filter((x) => x !== c) : [...form.audience, c] })}>
                  {on && <Check size={14} aria-hidden="true" />}
                  {c}
                </button>
              );
            })}
          </div>
          <label className="pw-field">
            Anders (optioneel)
            <input value={form.audienceOther} onChange={(e) => set({ audienceOther: e.target.value })} placeholder="Bijv. bezoekers van het theater" />
          </label>
        </>
      )}
      {step === 2 && (
        <>
          <h1 id="pw-onb-title">Welke klinkt als jij?</h1>
          <p className="pw-lead">Kies de tekst die het best bij je zaak past.</p>
          <div className="pw-tones" role="radiogroup" aria-label="Toon">
            {TONE_PRESETS.filter((t) => t.id !== "informatief").map((t) => (
              <button key={t.id} type="button" role="radio" aria-checked={form.tone === t.id} className="pw-tone" onClick={() => {
                  set({ tone: t.id });
                  window.setTimeout(() => setStep(3), 250);
                }}>
                <strong>{t.label}</strong>
                <span>“{t.example}”</span>
              </button>
            ))}
          </div>
        </>
      )}
      {step === 3 && (
        <>
          <h1 id="pw-onb-title">Vaste informatie</h1>
          <p className="pw-lead">Mafix gebruikt dit alleen als het in een post past.</p>
          <label className="pw-field">
            Openingstijden
            <input value={form.openingHours} onChange={(e) => set({ openingHours: e.target.value })} placeholder="Bijv. di t/m zo 16:00-22:00" />
          </label>
          <label className="pw-field">
            Adres
            <input value={form.address} onChange={(e) => set({ address: e.target.value })} placeholder="Straat en plaats" />
          </label>
          <label className="pw-field">
            Specialiteiten
            <input value={form.products} onChange={(e) => set({ products: e.target.value })} placeholder="Bijv. houtovenpizza, verse pasta" />
          </label>
          <label className="pw-field">
            Wat wil je nooit in je posts?
            <textarea rows={2} value={form.avoid} onChange={(e) => set({ avoid: e.target.value })} placeholder="Bijv. geen kortingen noemen, geen Engelse woorden" />
          </label>
        </>
      )}
      {error && (
        <p className="pw-error" role="alert">
          {error}
        </p>
      )}
      <div className="pw-nav">
        {step > 0 ? (
          <button type="button" className="pw-back" onClick={() => setStep(step - 1)}>
            <ArrowLeft size={18} aria-hidden="true" /> Terug
          </button>
        ) : (
          <span />
        )}
        <button type="button" className="pw-next" onClick={next}>
          {step === STEPS.length - 1 ? "Opslaan" : "Volgende"} <ArrowRight size={18} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
