"use client";
import { apiFetch, lastAnswer } from "@/lib/api-cache";
import { useCallback, useEffect, useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { SubpageHeader } from "@/components/page-layout";
import { notificationChannels } from "@/lib/security";
import { effectiveEnabled, isAlwaysOn } from "@/lib/notification-defaults";

type Preference = { event_type: string; channel: string; enabled: boolean };
type Notice = { id: string; title: string; body: string; read_at: string | null };

// Grouped by what the notification is about. Defaults and always-on
// e-mails come from src/lib/notification-defaults.ts (same as the server).
const GROUPS: { title: string; description: string; events: [string, string][] }[] = [
  { title: "Wekelijks overzicht", description: "Elke maandagochtend je resultaten van de afgelopen week.", events: [["weekly_insights", "Wekelijkse inzichten"]] },
  { title: "Inbox en klanten", description: "Nieuwe gesprekken van je gekoppelde kanalen.", events: [["new_conversation", "Nieuw gesprek in de Inbox"]] },
  {
    title: "Content en automatisering",
    description: "Wanneer Mafix iets voor je klaarzet of een planning afloopt.",
    events: [
      ["content_ready", "Content klaar voor goedkeuring"],
      ["content_published", "Content gepubliceerd"],
      ["content_failed", "Publicatie mislukt"],
      ["email_campaign_completed", "E-mailcampagne afgerond"],
    ],
  },
  {
    title: "Reviews",
    description: "Reviews op je Google Bedrijfsprofiel.",
    events: [
      ["new_review", "Nieuwe review"],
      ["negative_review", "Negatieve review"],
      ["review_reply_ready", "Reviewantwoord klaar"],
    ],
  },
  {
    title: "Abonnement en betalingen",
    description: "Je abonnement, betalingen en facturen.",
    events: [
      ["subscription_changed", "Abonnement gestart, gewijzigd of beëindigd"],
      ["payment_succeeded", "Betaling ontvangen"],
      ["payment_failed", "Betaling niet gelukt"],
    ],
  },
  {
    title: "Waarschuwingen en beveiliging",
    description: "Problemen die je aandacht nodig hebben. E-mails over je wachtwoord en beveiliging kun je niet uitzetten.",
    events: [
      ["integration_disconnected", "Koppeling verbroken of verlopen"],
      ["password_changed", "Wachtwoord gewijzigd"],
      ["security_alert", "Beveiligingsmelding"],
    ],
  },
];
const CHANNEL_LABEL: Record<string, string> = { IN_APP: "In Mafix", EMAIL: "E-mail", WHATSAPP: "WhatsApp", SMS: "Sms" };

export default function NotificationsPage() {
  const [known] = useState(() => lastAnswer<{ preferences: Preference[]; notifications: Notice[]; channels: Record<string, string> }>("/api/notifications"));
  const [preferences, setPreferences] = useState<Preference[]>(known?.preferences || []);
  const [notices, setNotices] = useState<Notice[]>(known?.notifications || []);
  const [channels, setChannels] = useState<Record<string, string>>(known?.channels || {});
  const [loaded, setLoaded] = useState(!!known);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");
  const load = useCallback(async () => {
    const r = await apiFetch("/api/notifications");
    const b = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(b.error || "Meldingen konden niet worden geladen.");
    setPreferences(b.preferences);
    setNotices(b.notifications);
    setChannels(b.channels);
    setLoaded(true);
  }, []);
  useEffect(() => {
    load().catch((e) => {
      setMessage(e.message);
      setLoaded(true);
    });
  }, [load]);
  async function update(key: string, body: unknown) {
    setBusy(key);
    setMessage("");
    try {
      const r = await fetch("/api/notifications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const b = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(b.error || "Opslaan is niet gelukt.");
      await load();
      setMessage("Opgeslagen.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Opslaan is niet gelukt.");
    } finally {
      setBusy("");
    }
  }
  // Only channels the server reports as available are shown as switches.
  const usable = notificationChannels.filter((c) => channels[c] === "available" || channels[c] === "configured");
  const unread = notices.filter((n) => !n.read_at).length;
  return (
    <>
      <SubpageHeader title="Meldingen" subtitle="Kies waarover je bericht wilt krijgen en waar." />
      <section className="panel account-panel">
        <div className="section-heading">
          <div>
            <h2>
              <Bell size={18} aria-hidden="true" /> Recente meldingen
            </h2>
            <p>{unread ? `${unread} ongelezen` : "Je bent helemaal bij."}</p>
          </div>
          {unread > 0 && (
            <button type="button" disabled={!!busy} className="button secondary" onClick={() => update("read-all", { action: "read" })}>
              <CheckCheck size={15} /> Alles gelezen
            </button>
          )}
        </div>
        <div className="account-panel-body">
          {!loaded ? (
            <p className="field-note" role="status">
              Laden…
            </p>
          ) : notices.length === 0 ? (
            <p className="field-note">Je hebt nog geen meldingen.</p>
          ) : (
            <ul className="st-notices">
              {notices.map((n) => (
                <li key={n.id} className={n.read_at ? "" : "is-unread"}>
                  <div>
                    <strong>{n.title}</strong>
                    <p>{n.body}</p>
                  </div>
                  {!n.read_at && (
                    <button type="button" disabled={!!busy} className="text-button" onClick={() => update("read-" + n.id, { action: "read", id: n.id })}>
                      Gelezen
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
      {GROUPS.map((g) => (
        <section className="panel account-panel" key={g.title}>
          <div className="section-heading">
            <div>
              <h2>{g.title}</h2>
              <p>{g.description}</p>
            </div>
          </div>
          <div className="account-panel-body st-pref-table">
            {g.events.map(([event, label]) => (
              <div className="st-pref-row" key={event}>
                <span className="st-pref-label">{label}</span>
                <span className="st-pref-switches">
                  {usable.map((channel) => {
                    const on = effectiveEnabled(preferences, event, channel);
                    const locked = isAlwaysOn(event, channel);
                    const key = event + channel;
                    return (
                      <label key={channel} className="st-switch">
                        <input
                          type="checkbox"
                          role="switch"
                          disabled={!!busy || locked}
                          checked={on}
                          title={locked ? "Altijd aan voor je veiligheid" : undefined}
                          onChange={(e) => update(key, { action: "preference", event_type: event, channel, enabled: e.target.checked })}
                        />
                        <span className="st-switch-track" aria-hidden="true" />
                        <span>{CHANNEL_LABEL[channel] || channel}</span>
                      </label>
                    );
                  })}
                  {!usable.length && loaded && <small className="field-note">Nog geen meldingskanalen beschikbaar.</small>}
                </span>
              </div>
            ))}
          </div>
        </section>
      ))}
      <p role="status" className="st-feedback">
        {message}
      </p>
    </>
  );
}
