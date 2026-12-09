"use client";
import { useState } from "react";
import { AlertTriangle, Star } from "lucide-react";
import { RATING_KEYS, ratingRules, type RatingKey, type RatingRule, type ReviewAutoReplySettings } from "@/lib/review-model";

/**
 * Per star rating (5 → 1): automatic replies on or off, and "direct plaatsen"
 * or "eerst ter goedkeuring". Default for 1–3 stars: ter goedkeuring.
 * Sensitive reviews are never placed unattended, whatever is chosen here.
 */
export function RatingRulesEditor({ settings, onChange }: { settings: ReviewAutoReplySettings; onChange: (s: ReviewAutoReplySettings) => Promise<void> | void }) {
  const rules = ratingRules(settings);
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState(false);

  async function set(k: RatingKey, patch: Partial<RatingRule>) {
    const next = { ...rules, [k]: { ...rules[k], ...patch } };
    setBusy(true);
    setSaved("");
    try {
      await onChange({ ...settings, ratingRules: next });
      setSaved("Opgeslagen.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <fieldset className="rvr" aria-busy={busy}>
      <legend>Per sterrenaantal</legend>
      <p className="rvr-help">Kies per score of Mavix antwoordt, en of het antwoord direct op Google komt of eerst bij jou ter goedkeuring.</p>
      <div className="rvr-table" role="table" aria-label="Automatisch beantwoorden per sterrenaantal">
        <div className="rvr-row rvr-head" role="row">
          <span role="columnheader">Score</span>
          <span role="columnheader">Automatisch</span>
          <span role="columnheader">Wat doet Mavix?</span>
        </div>
        {RATING_KEYS.map((k) => {
          const r = rules[k];
          const n = Number(k);
          const label = `${n} ${n === 1 ? "ster" : "sterren"}`;
          return (
            <div key={k} className={"rvr-row" + (r.enabled ? "" : " is-off")} role="row">
              <span role="cell" className="rvr-stars" aria-label={label}>
                {Array.from({ length: 5 }, (_, i) => (
                  <Star key={i} size={13} aria-hidden="true" className={i < n ? "is-on" : ""} />
                ))}
                <span className="rvr-stars-text">{label}</span>
              </span>
              <span role="cell">
                <label className="rvr-switch">
                  <input type="checkbox" role="switch" checked={r.enabled} onChange={(e) => void set(k, { enabled: e.target.checked })} disabled={busy} aria-label={`Automatisch beantwoorden voor ${label}`} />
                  <span aria-hidden="true" />
                  <em>{r.enabled ? "Aan" : "Uit"}</em>
                </label>
              </span>
              <span role="cell">
                <span className="rvr-seg" role="radiogroup" aria-label={`Hoe Mavix ${label} beantwoordt`}>
                  {(
                    [
                      ["approve", "Eerst ter goedkeuring"],
                      ["publish", "Direct plaatsen"],
                    ] as [RatingRule["mode"], string][]
                  ).map(([mode, text]) => (
                    <button key={mode} type="button" role="radio" aria-checked={r.mode === mode} disabled={!r.enabled || busy} onClick={() => void set(k, { mode })}>
                      {text}
                    </button>
                  ))}
                </span>
                {r.enabled && r.mode === "publish" && n <= 2 && (
                  <small className="rvr-warn">
                    <AlertTriangle size={12} aria-hidden="true" /> Niet aanbevolen: lage scores verdienen een persoonlijk antwoord.
                  </small>
                )}
              </span>
            </div>
          );
        })}
      </div>
      <p className="rvr-note">Klachten en gevoelige onderwerpen (gezondheid, allergie, geld terug, juridisch) zet Mavix altijd eerst ter goedkeuring klaar, ook als je &quot;direct plaatsen&quot; kiest.</p>
      {saved && (
        <small role="status" className="rvr-saved">
          {saved}
        </small>
      )}
    </fieldset>
  );
}

/** Short summary for confirmations: which ratings go out directly. */
export function directSummary(settings: ReviewAutoReplySettings) {
  const rules = ratingRules(settings);
  const direct = RATING_KEYS.filter((k) => rules[k].enabled && rules[k].mode === "publish").map(Number).sort((a, b) => b - a);
  const approve = RATING_KEYS.filter((k) => rules[k].enabled && rules[k].mode === "approve").map(Number).sort((a, b) => b - a);
  const list = (a: number[]) => (a.length ? a.join(", ").replace(/, (\d)$/, " en $1") + (a.length === 1 && a[0] === 1 ? " ster" : " sterren") : "");
  return { direct: list(direct), approve: list(approve) };
}
