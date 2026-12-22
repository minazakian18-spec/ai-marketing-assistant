import Link from "next/link";
import { Check, AlertCircle, ArrowUpRight } from "lucide-react";
import { GmailLogo as Mail } from "@/components/brand-logos";
import {
  emailReadiness,
  type EmailCampaign,
} from "@/lib/email-model";
import type { Profile } from "@/lib/types";
import { emailMissed } from "@/lib/access-state";
export function EmailStatus({ campaign }: { campaign: Pick<EmailCampaign, "status" | "reason" | "date"> }) {
  const { status } = campaign;
  const missed = emailMissed(campaign);
  return (
    <span
      key={status}
      data-status={status}
      className={
        "badge " +
        (status === "blocked"
          ? "draft"
          : status === "sent"
            ? "approved"
            : status)
      }
    >
      {
        {
          draft: "Wacht op goedkeuring",
          approved: "Goedgekeurd",
          scheduled: missed ? "Gemist" : "Ingepland",
          rejected: "Afgewezen",
          blocked: missed ? "Gemist" : "Geblokkeerd",
          sent: "Verzonden (gesimuleerd)",
        }[status]
      }
    </span>
  );
}
export function EmailPerformance() {
  return (
    <section className="panel email-performance">
      <div className="ig-card-head">
        <h2>
          <Mail size={17} />
          E-mail performance
        </h2>
      </div>
      <p className="ws-muted">
        Open rate en click rate verschijnen hier zodra campagnes via een
        gekoppeld e-mailaccount verstuurd worden.
      </p>
      <Link className="text-link" href="/account/integraties">
        Integraties bekijken <ArrowUpRight size={14} />
      </Link>
    </section>
  );
}
export function EmailReadiness({
  profile,
  campaigns,
}: {
  profile: Profile;
  campaigns: EmailCampaign[];
}) {
  const r = emailReadiness(profile, campaigns);
  return (
    <section className="panel ig-readiness">
      <div className="ig-card-head">
        <h2>Email readiness</h2>
        <strong>{r.score}%</strong>
      </div>
      <progress max={100} value={r.score} aria-label="Email readiness" />
      <ul>
        {r.checks.map((c) => (
          <li className={c.done ? "complete" : ""} key={c.label}>
            {c.done ? <Check size={15} /> : <AlertCircle size={15} />} {c.label}
          </li>
        ))}
      </ul>
      <Link className="button secondary full" href="/brand-hub">
        Verbeter Brand Hub
      </Link>
      <p className="field-note">
        Gebaseerd op jouw lokale merkgegevens en de gedeelde voorbeeldcontacten.
      </p>
    </section>
  );
}
