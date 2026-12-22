import "server-only";
import { hasAccess } from "./workspace-access";
import { adminClient } from "./supabase";
import { sendNotice } from "./email";
import { effectiveEnabled } from "../notification-defaults";

// One place that delivers a notification on every channel the member chose in
// Account > Meldingen: in Mafix, by e-mail (Resend) and by WhatsApp (Twilio).
// Delivery problems never break the action that caused the notification.
//
// WhatsApp (Twilio): TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and
// TWILIO_WHATSAPP_FROM ("whatsapp:+31..."). Meta only allows messages a
// business starts with an approved template: set TWILIO_WHATSAPP_CONTENT_SID
// to a template with {{1}} = title and {{2}} = text. Without it Twilio only
// delivers inside an open 24-hour conversation (or the sandbox).

export type NotifyInput = {
  workspaceId: string;
  event: string;
  title: string;
  body: string;
  /** Path in Mafix the notification links to, e.g. "/inbox". */
  link?: string;
  entity?: { type: string; id: string };
  /** Stable key so a repeated run never e-mails twice (e.g. "2026-W50"). */
  dedupe?: string;
};

export const whatsappConfigured = () => !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_WHATSAPP_FROM);

async function sendWhatsApp(to: string, title: string, body: string) {
  const phone = to.replace(/[\s()-]/g, "");
  if (!/^\+[1-9]\d{7,14}$/.test(phone) || !whatsappConfigured()) return;
  const sid = process.env.TWILIO_ACCOUNT_SID!;
  const params = new URLSearchParams({ To: "whatsapp:" + phone, From: process.env.TWILIO_WHATSAPP_FROM! });
  if (process.env.TWILIO_WHATSAPP_CONTENT_SID) {
    params.set("ContentSid", process.env.TWILIO_WHATSAPP_CONTENT_SID);
    params.set("ContentVariables", JSON.stringify({ 1: title.slice(0, 100), 2: body.slice(0, 500) }));
  } else params.set("Body", `${title}\n${body}`.slice(0, 1500));
  await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: { Authorization: "Basic " + Buffer.from(sid + ":" + process.env.TWILIO_AUTH_TOKEN).toString("base64"), "Content-Type": "application/x-www-form-urlencoded" },
    body: params,
    signal: AbortSignal.timeout(10000),
  });
}

export async function notify(n: NotifyInput) {
  try {
    const db = adminClient();
    // No access: everything stops, notifications included.
    if (!(await hasAccess(n.workspaceId))) return;
    // Every member gets it on the channels that are on for them: their saved
    // choice, or the default (src/lib/notification-defaults.ts).
    const [{ data: members }, { data: saved }] = await Promise.all([
      db.from("workspace_members").select("user_id").eq("workspace_id", n.workspaceId).eq("access_status", "approved"),
      db.from("notification_preferences").select("user_id,event_type,channel,enabled").eq("workspace_id", n.workspaceId).eq("event_type", n.event),
    ]);
    const ids = [...new Set((members || []).map((m) => m.user_id as string))];
    const on = (userId: string, channel: string) => effectiveEnabled((saved || []).filter((p) => p.user_id === userId) as { event_type: string; channel: string; enabled: boolean }[], n.event, channel);
    const by = (channel: string) => ids.filter((id) => on(id, channel));
    const inApp = by("IN_APP");
    if (inApp.length)
      await db.from("notifications").insert(
        inApp.map((recipient_id) => ({ workspace_id: n.workspaceId, recipient_id, event_type: n.event, title: n.title.slice(0, 200), body: n.body.slice(0, 500), ...(n.entity ? { related_entity_type: n.entity.type, related_entity_id: n.entity.id } : {}) })),
      );
    const link = n.link ? (process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || "") + n.link : undefined;
    for (const userId of by("EMAIL")) {
      const { data } = await db.auth.admin.getUserById(userId);
      const email = data?.user?.email;
      if (email) await sendNotice(email, { title: n.title, body: n.body, link, key: `notify-${n.event}-${userId}-${n.entity?.id || n.dedupe || Date.now()}` });
    }
    const whatsapp = by("WHATSAPP");
    if (whatsapp.length && whatsappConfigured()) {
      const { data: people } = await db.from("profiles").select("id,phone").in("id", whatsapp);
      for (const p of people || []) if (p.phone) await sendWhatsApp(String(p.phone), "Mafix: " + n.title, n.body).catch(() => null);
    }
  } catch {
    console.error(JSON.stringify({ event: "notify_failed", type: n.event }));
  }
}
