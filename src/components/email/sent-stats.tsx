"use client";
import { apiFetch, lastAnswer } from "@/lib/api-cache";
import { useEffect, useState } from "react";
import Link from "next/link";
import { MailOpen, MousePointerClick } from "lucide-react";
import { isBrowserDemo } from "@/lib/demo";
import type { EmailCampaign } from "@/lib/email-model";
import { audienceLabel } from "@/lib/email-wizard";

// Overview: every sent e-mail with how many people opened it and clicked.
// Numbers come only from the e-mail provider's events (/api/email/stats);
// without them Mafix shows a dash, never an estimate.

type Stat = { campaignId: string; sentAt: string; status: string; recipients: number; sent: number; opened: number; clicked: number };

const pct = (n: number, of: number) => (of > 0 ? Math.round((n / of) * 100) + "%" : "–");

export function SentEmails({ campaigns }: { campaigns: EmailCampaign[] }) {
  const demo = isBrowserDemo();
  const [stats, setStats] = useState<Stat[] | null>(() => lastAnswer<{ items?: Stat[] }>("/api/email/stats")?.items ?? null);
  const [error, setError] = useState("");
  const sent = campaigns.filter((c) => c.status === "sent").sort((a, b) => (b.delivery?.sentAt || b.updatedAt || b.date).localeCompare(a.delivery?.sentAt || a.updatedAt || a.date));
  const real = sent.filter((c) => c.delivery).length;

  useEffect(() => {
    if (demo || !real) return;
    let active = true;
    apiFetch("/api/email/stats")
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!active) return;
        if (r.ok) setStats(d.items || []);
        else setError(d.error || "De cijfers konden niet worden geladen.");
      })
      .catch(() => active && setError("De cijfers konden niet worden geladen."));
    return () => {
      active = false;
    };
  }, [demo, real]);

  return (
    <section className="ew-sent" aria-labelledby="ew-sent-title">
      <div className="ig-section-title">
        <div>
          <h2 id="ew-sent-title">Verzonden e-mails</h2>
          <p className="field-note">Per e-mail: hoeveel mensen hem openden en op een link klikten.</p>
        </div>
      </div>
      {!sent.length ? (
        <p className="ew-sent-empty">
          Nog geen e-mails verstuurd. <Link href="/email?tab=assist">Maak je eerste e-mail</Link>.
        </p>
      ) : (
        <ul className="ew-sent-list">
          {sent.map((c) => {
            const s = stats?.find((x) => x.campaignId === c.id);
            const base = s?.sent || c.delivery?.recipients || 0;
            return (
              <li key={c.id}>
                <Link href={"/email?tab=assist&campaign=" + encodeURIComponent(c.id)} className="ew-sent-row">
                  <span className="ew-sent-main">
                    <strong>{c.subject || c.title}</strong>
                    <small>
                      {c.delivery
                        ? `${new Date(c.delivery.sentAt).toLocaleDateString("nl-NL", { day: "numeric", month: "short", year: "numeric" })} · ${audienceLabel(c.audience)} · ${c.delivery.recipients} ${c.delivery.recipients === 1 ? "ontvanger" : "ontvangers"}`
                        : "Gesimuleerd, niet echt verstuurd"}
                    </small>
                  </span>
                  {c.delivery ? (
                    <>
                      <span className="ew-sent-metric" title="Geopend">
                        <MailOpen size={15} aria-hidden="true" />
                        <b>{s ? s.opened : "–"}</b>
                        <small>geopend {s ? "(" + pct(s.opened, base) + ")" : ""}</small>
                      </span>
                      <span className="ew-sent-metric" title="Kliks">
                        <MousePointerClick size={15} aria-hidden="true" />
                        <b>{s ? s.clicked : "–"}</b>
                        <small>kliks {s ? "(" + pct(s.clicked, base) + ")" : ""}</small>
                      </span>
                    </>
                  ) : (
                    <span className="ew-sent-metric is-muted">Geen cijfers</span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {error && (
        <p className="cs-error" role="alert">
          {error}
        </p>
      )}
      {real > 0 && (
        <p className="field-note">
          {demo ? "Cijfers zie je met een echt account." : "Cijfers komen van de e-mailprovider. Openingen zijn een indicatie: sommige e-mailprogramma’s blokkeren of openen afbeeldingen automatisch."}
        </p>
      )}
    </section>
  );
}
