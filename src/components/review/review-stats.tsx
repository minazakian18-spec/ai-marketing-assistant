"use client";
import { useMemo } from "react";
import { monthlyTrend, reviewStats, type GoogleReview } from "@/lib/reviews/google";
import { StarRating } from "./shared";

const nl = (n: number, digits = 1) => n.toLocaleString("nl-NL", { minimumFractionDigits: digits, maximumFractionDigits: digits });
function hours(h: number) {
  if (h < 24) return h + " uur";
  const d = Math.round(h / 24);
  return d + (d === 1 ? " dag" : " dagen");
}

// Overzicht: statistics only (no review cards). Every figure is calculated
// from the reviews Google returned; nothing is estimated or generated.
export function ReviewStatsView({ reviews, googleAverage, googleTotal, complete }: { reviews: GoogleReview[]; googleAverage: number | null; googleTotal: number | null; complete: boolean }) {
  const s = useMemo(() => reviewStats(reviews), [reviews]);
  const trend = useMemo(() => monthlyTrend(reviews, 12), [reviews]);
  const maxCount = Math.max(1, ...trend.map((m) => m.count));
  const maxDist = Math.max(1, ...s.distribution.map((d) => d.count));
  const score = complete && s.mean !== null ? s.mean : googleAverage;
  const delta = s.last90.mean !== null && s.prev90.mean !== null ? Math.round((s.last90.mean - s.prev90.mean) * 10) / 10 : null;

  if (!reviews.length) return <p className="rvl-empty">Er zijn nog geen reviews voor deze locatie. Zodra er reviews zijn, zie je hier de cijfers.</p>;

  return (
    <div className="rvs">
      <section className="rvs-kpis" aria-label="Kerncijfers">
        <div className="rvs-kpi">
          <span>Gemiddelde beoordeling</span>
          <strong>{score !== null ? nl(score) : "—"}</strong>
          {score !== null && <StarRating rating={Math.round(score)} />}
        </div>
        <div className="rvs-kpi">
          <span>Totaal aantal reviews</span>
          <strong>{googleTotal ?? s.total}</strong>
          {!complete && <small>{s.total} geladen</small>}
        </div>
        <div className="rvs-kpi">
          <span>Nieuwe reviews</span>
          <strong>{s.newThirty}</strong>
          <small>afgelopen 30 dagen</small>
        </div>
        <div className={"rvs-kpi" + (s.unanswered ? " is-warn" : "")}>
          <span>Onbeantwoord</span>
          <strong>{s.unanswered}</strong>
          <small>{s.unansweredWithText} met tekst</small>
        </div>
        <div className="rvs-kpi">
          <span>Percentage beantwoord</span>
          <strong>{s.replyRate !== null ? s.replyRate + "%" : "—"}</strong>
        </div>
        <div className="rvs-kpi">
          <span>Reactietijd (mediaan)</span>
          <strong>{s.medianReplyHours !== null ? hours(s.medianReplyHours) : "—"}</strong>
          <small>tot de laatste versie van je antwoord</small>
        </div>
      </section>

      <div className="rvs-grid">
        <section className="rvs-card" aria-labelledby="rvs-dist">
          <h3 id="rvs-dist">Verdeling per aantal sterren</h3>
          <ul className="rvs-dist">
            {s.distribution.map((d) => (
              <li key={d.stars}>
                <span>{d.stars} ★</span>
                <span className="rvs-bar" aria-hidden="true">
                  <i style={{ width: (d.count / maxDist) * 100 + "%" }} />
                </span>
                <span>{d.count}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="rvs-card" aria-labelledby="rvs-trend">
          <h3 id="rvs-trend">Ontwikkeling per maand</h3>
          {trend.length > 1 ? (
            <div className="rvl-trend" aria-label="Reviews per maand">
              {trend.map((m) => (
                <div key={m.month} className="rvl-trend-col">
                  <span className="rvl-trend-bar" style={{ height: Math.max(4, (m.count / maxCount) * 64) + "px" }} aria-hidden="true" />
                  <small>{new Date(m.month + "-01T12:00:00Z").toLocaleDateString("nl-NL", { month: "short" })}</small>
                  <span className="sr-only">
                    {m.count} reviews{m.average !== null ? `, gemiddeld ${m.average}` : ""}
                  </span>
                  <small aria-hidden="true" className="mb-only">{m.count ? `${m.count} · ${m.average ?? "—"}★` : "0"}</small>
                  <small aria-hidden="true" className="mb-hide">{m.count ? `${m.count} ${m.count === 1 ? "review" : "reviews"} · ${m.average === null ? "—" : nl(m.average)} ★` : "geen"}</small>
                </div>
              ))}
            </div>
          ) : (
            <p className="rvs-muted">Nog te weinig maanden met reviews voor een trend.</p>
          )}
          <p className="rvs-compare">
            Laatste 90 dagen: {s.last90.count} reviews{s.last90.mean !== null ? `, gemiddeld ${nl(s.last90.mean)}` : ""}. Daarvoor: {s.prev90.count}
            {s.prev90.mean !== null ? `, gemiddeld ${nl(s.prev90.mean)}` : ""}.
            {delta !== null && delta !== 0 && <strong className={delta > 0 ? "is-up" : "is-down"}> {delta > 0 ? "▲ " : "▼ "}{nl(Math.abs(delta))} ster</strong>}
          </p>
        </section>
      </div>
      {complete && googleAverage !== null && s.mean !== null && Math.abs(googleAverage - s.mean) >= 0.2 && (
        <p className="rvs-muted">Google noemt in zijn API een gemiddelde van {nl(googleAverage)}; het getal op Google Maps kan hiervan afwijken.</p>
      )}
    </div>
  );
}
