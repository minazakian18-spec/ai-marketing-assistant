// What a member receives when they have not changed a setting yet. Shared by
// the server (notify) and Account > Meldingen, so the switches show what
// really happens. A saved preference always wins, except for ALWAYS_ON.

/** Events that are always e-mailed: account security cannot be switched off. */
export const ALWAYS_ON = ["security_alert", "password_changed"] as const;

/** E-mail is on by default for these; everything is on in Mafix itself. */
const EMAIL_DEFAULT = new Set([
  "payment_failed",
  "payment_succeeded",
  "subscription_changed",
  "security_alert",
  "password_changed",
  "integration_disconnected",
  "content_failed",
  "negative_review",
  "weekly_insights",
]);

export function defaultEnabled(event: string, channel: string) {
  if (channel === "IN_APP") return true;
  if (channel === "EMAIL") return EMAIL_DEFAULT.has(event);
  return false;
}

export function isAlwaysOn(event: string, channel: string) {
  return channel === "EMAIL" && (ALWAYS_ON as readonly string[]).includes(event);
}

/** Effective setting: always-on, else the saved choice, else the default. */
export function effectiveEnabled(saved: { event_type: string; channel: string; enabled: boolean }[], event: string, channel: string) {
  if (isAlwaysOn(event, channel)) return true;
  const row = saved.find((p) => p.event_type === event && p.channel === channel);
  return row ? row.enabled : defaultEnabled(event, channel);
}
