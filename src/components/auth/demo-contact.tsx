import { CalendarCheck, Phone } from "lucide-react";
import { DEMO_PHONE, demoBookingUrl } from "@/lib/contact";

// Fast ways to reach us next to the demo form: call now, or book a moment.
export function DemoContact({ compact = false }: { compact?: boolean }) {
  const booking = demoBookingUrl();
  return (
    <div className={"demo-contact" + (compact ? " is-compact" : "")}>
      {!compact && <p className="demo-contact-title">Liever meteen contact?</p>}
      <div className="demo-contact-actions">
        <a className="mkt-btn mkt-btn-secondary demo-contact-btn" href={"tel:" + DEMO_PHONE.tel}>
          <Phone size={16} aria-hidden="true" /> Bel direct: {DEMO_PHONE.display}
        </a>
        {booking && (
          <a className="mkt-btn mkt-btn-primary demo-contact-btn" href={booking} target="_blank" rel="noopener noreferrer">
            <CalendarCheck size={16} aria-hidden="true" /> Plan zelf een moment
          </a>
        )}
      </div>
      {booking && <small>Je kiest een tijd in onze agenda en krijgt een uitnodiging voor Google Agenda, Apple Agenda of Outlook.</small>}
      {!compact && <p className="demo-contact-or">of laat je gegevens achter, dan nemen wij contact op</p>}
    </div>
  );
}
