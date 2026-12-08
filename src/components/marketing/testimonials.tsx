import { Reveal } from "./reveal";

export type Testimonial = {
  quote: string;
  name: string;
  role: string;
  rating?: number;
};

// No fabricated quotes. Pass real, verified testimonials in here once they
// exist — until then this list stays empty and the section renders nothing.
const realTestimonials: Testimonial[] = [
  // Telepizza Amstelveen (beta partner): Mario's words, lightly edited for
  // readability with the owner's intent kept; confirm the final text with him.
  {
    quote:
      "Na het werk ging ik thuis altijd nog door met mijn marketing. Dat hoeft nu niet meer, want het gaat grotendeels automatisch. En door de uitstekende service voel ik me er helemaal op mijn gemak bij.",
    name: "Mario",
    role: "Eigenaar, Telepizza Amstelveen",
  },
];

export function Testimonials() {
  if (realTestimonials.length === 0) return null;
  // One verified quote reads best as a single large quote, not as a lone card
  // in an empty grid.
  if (realTestimonials.length === 1) {
    const t = realTestimonials[0];
    return (
      <section className="mkt-section mkt-section-tight mkt-quote-section" id="reviews" aria-labelledby="mkt-quote-title">
        <div className="mkt-container">
          <Reveal>
            <figure className="mkt-quote">
              <h2 id="mkt-quote-title" className="mkt-eyebrow">Een beta-partner aan het woord</h2>
              <blockquote>
                <p>{t.quote}</p>
              </blockquote>
              <figcaption>
                <span className="mkt-testimonial-avatar" aria-hidden="true">
                  {t.name.slice(0, 1)}
                </span>
                <span>
                  <strong>{t.name}</strong>
                  <span>{t.role}</span>
                </span>
              </figcaption>
            </figure>
          </Reveal>
        </div>
      </section>
    );
  }
  return (
    <section className="mkt-section mkt-section-tight" id="reviews">
      <div className="mkt-container">
        <Reveal>
          <div className="mkt-section-head">
            <span className="mkt-eyebrow">Reviews</span>
            <h2 className="mkt-h2">Wat klanten zeggen</h2>
          </div>
        </Reveal>
        <div className="mkt-testimonial-grid">
          {realTestimonials.map((t, i) => (
            <Reveal delay={i * 90} key={t.name + i}>
              <div className="mkt-testimonial-card">
                {t.rating && (
                  <span className="mkt-testimonial-rating">
                    {"★".repeat(t.rating)}
                  </span>
                )}
                <p>{t.quote}</p>
                <div className="mkt-testimonial-person">
                  <span className="mkt-testimonial-avatar">
                    {t.name.slice(0, 1)}
                  </span>
                  <div>
                    <strong>{t.name}</strong>
                    <span>{t.role}</span>
                  </div>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
