import "server-only";
import { openWorkspaces } from "./workspace-access";
import { adminClient } from "./supabase";
import { notify } from "./notify";

// Weekly overview ("wekelijkse inzichten"), sent on Monday morning
// (Europe/Amsterdam) through notify(), so it follows Account > Meldingen
// (e-mail on by default). Runs from the 5-minute cron; each workspace gets
// it once per ISO week (audit_logs event "weekly_insights:<week>").

function isoWeek(d: Date) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const start = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return `${t.getUTCFullYear()}-W${String(Math.ceil(((t.getTime() - start.getTime()) / 86400000 + 1) / 7)).padStart(2, "0")}`;
}

/** Monday between 08:00 and 12:00 in the Netherlands. */
export function isDigestWindow(now = new Date()) {
  const nl = new Date(now.toLocaleString("en-US", { timeZone: "Europe/Amsterdam" }));
  return nl.getDay() === 1 && nl.getHours() >= 8 && nl.getHours() < 12;
}

export function digestText(c: { published: number; failed: number; reviews: number; avg: number | null; emails: number; conversations: number }) {
  const lines = [
    `Posts geplaatst: ${c.published}${c.failed ? ` (${c.failed} niet gelukt)` : ""}`,
    `Nieuwe Google-reviews: ${c.reviews}${c.avg ? ` (gemiddeld ${c.avg.toFixed(1).replace(".", ",")} sterren)` : ""}`,
    `E-mails verstuurd: ${c.emails}`,
    `Nieuwe gesprekken in je Inbox: ${c.conversations}`,
  ];
  return "Zo ging je marketing de afgelopen 7 dagen:\n\n" + lines.join("\n") + "\n\nBekijk de details en de kansen voor deze week in Mafix.";
}

export async function runWeeklyInsights(now = new Date(), limit = 25) {
  if (!isDigestWindow(now)) return 0;
  const db = adminClient();
  const week = isoWeek(now);
  const since = new Date(now.getTime() - 7 * 86400000).toISOString();
  const { data: approved } = await db.from("workspaces").select("id").eq("access_status", "approved").is("deleted_at", null).limit(500);
  const open = await openWorkspaces((approved || []).map((w) => w.id as string), now.getTime());
  const spaces = (approved || []).filter((w) => open.has(w.id as string));
  const { data: done } = await db.from("audit_logs").select("workspace_id").eq("event", "weekly_insights:" + week);
  const sent = new Set((done || []).map((d) => d.workspace_id as string));
  let count = 0;
  for (const w of spaces) {
    if (count >= limit || sent.has(w.id as string)) continue;
    const id = w.id as string;
    // Mark first, so a crash or overlap never sends twice.
    const { error } = await db.from("audit_logs").insert({ workspace_id: id, event: "weekly_insights:" + week });
    if (error) continue;
    const count_ = async (table: string, build: (q: ReturnType<ReturnType<typeof db.from>["select"]>) => unknown) => {
      const r = (await build(db.from(table).select("*", { count: "exact", head: true }).eq("workspace_id", id))) as { count: number | null };
      return r.count || 0;
    };
    const [published, failed, emails, conversations, reviewRows] = await Promise.all([
      count_("instagram_publications", (q) => q.eq("status", "published").gte("created_at", since)),
      count_("instagram_publications", (q) => q.eq("status", "failed").gte("created_at", since)),
      db.from("email_campaign_runs").select("sent").eq("workspace_id", id).gte("created_at", since).then((r) => (r.data || []).reduce((n, x) => n + Number(x.sent || 0), 0)),
      count_("inbox_conversations", (q) => q.gte("created_at", since)),
      db.from("google_reviews").select("rating").eq("workspace_id", id).gte("create_time", since).then((r) => r.data || []),
    ]);
    const rated = reviewRows.filter((r) => r.rating);
    const avg = rated.length ? rated.reduce((n, r) => n + Number(r.rating), 0) / rated.length : null;
    await notify({ workspaceId: id, event: "weekly_insights", title: "Je week in Mafix", body: digestText({ published, failed, reviews: reviewRows.length, avg, emails, conversations }), link: "/inzichten", dedupe: week });
    count++;
  }
  return count;
}
