import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { Review, ResponseMode } from "@/lib/review-model";
import { responseModeName } from "@/lib/review-model";
import { StarRating } from "./shared";

const nl = (n: number) => n.toLocaleString("nl-NL", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

// Overzicht in testmodus: only figures about the example reviews, laid out
// like the live overview (review-stats.tsx). The reviews themselves are in
// the Reviews tab, where you answer them.
export function ReviewOverview({ reviews, mode, enabled }: { reviews: Review[]; mode: ResponseMode; enabled: boolean }) {
  const count = reviews.length;
  const average = count ? reviews.reduce((sum, r) => sum + r.rating, 0) / count : null;
  const answered = reviews.filter((r) => r.status === "published").length;
  const open = reviews.filter((r) => r.status !== "published");
  const openWithText = open.filter((r) => r.text.trim()).length;
  const flagged = reviews.filter((r) => r.status === "flagged").length;
  const auto = reviews.filter((r) => r.autoHandled).length;
  const distribution = [5, 4, 3, 2, 1].map((stars) => ({ stars, count: reviews.filter((r) => r.rating === stars).length }));
  const maxDist = Math.max(1, ...distribution.map((d) => d.count));

  if (!count) return <p className="rvl-empty">Er zijn nog geen voorbeeldreviews.</p>;

  return (
    <div className="rvs">
      <section className="rvs-kpis" aria-label="Kerncijfers (voorbeeldgegevens)">
        <div className="rvs-kpi">
          <span>Gemiddelde beoordeling</span>
          <strong>{average !== null ? nl(average) : "—"}</strong>
          {average !== null && <StarRating rating={Math.round(average)} />}
        </div>
        <div className="rvs-kpi">
          <span>Totaal aantal reviews</span>
          <strong>{count}</strong>
          <small>voorbeeldgegevens</small>
        </div>
        <div className={"rvs-kpi" + (open.length ? " is-warn" : "")}>
          <span>Onbeantwoord</span>
          <strong>{open.length}</strong>
          <small>{openWithText} met tekst</small>
        </div>
        <div className="rvs-kpi">
          <span>Beantwoordingspercentage</span>
          <strong>{Math.round((answered / count) * 100)}%</strong>
        </div>
        <div className="rvs-kpi">
          <span>Aandacht nodig</span>
          <strong>{flagged}</strong>
          <small>lage score of klacht</small>
        </div>
      </section>

      <div className="rvs-grid">
        <section className="rvs-card" aria-labelledby="rvs-dist-demo">
          <h3 id="rvs-dist-demo">Verdeling per aantal sterren</h3>
          <ul className="rvs-dist">
            {distribution.map((d) => (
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
        <section className="rvs-card" aria-labelledby="rvs-auto-demo">
          <h3 id="rvs-auto-demo">Automatisch beantwoorden</h3>
          <dl className="rvs-facts">
            <div>
              <dt>Stand</dt>
              <dd>{enabled ? responseModeName(mode) : "Uit"}</dd>
            </div>
            <div>
              <dt>Automatisch beantwoord</dt>
              <dd>{auto} (simulatie)</dd>
            </div>
          </dl>
          <Link className="text-link" href="/reviews?tab=auto-reply">
            Instellingen bekijken <ArrowRight size={13} aria-hidden="true" />
          </Link>
        </section>
      </div>
      <p className="rvs-muted">
        Je reviews beantwoord je onder <Link href="/reviews?tab=inbox">Reviews</Link>.
      </p>
    </div>
  );
}
