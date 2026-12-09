import { NextResponse, after } from "next/server";
import { adminClient } from "@/lib/server/supabase";
import { verifyWebhook } from "@/lib/server/higgsfield";
import { advanceVideo, jobForProviderRequest } from "@/lib/server/media-jobs";

// Higgsfield calls this when a request is completed, failed or blocked
// (Standard Webhooks). Only signed, fresh and new events are accepted; the
// payload is a signal only: the job is checked against Higgsfield's status
// API before anything is stored or settled.
export async function POST(request: Request) {
  const secret = process.env.HF_WEBHOOK_SECRET || "";
  const raw = await request.text();
  if (raw.length > 64_000) return NextResponse.json({ error: "Te groot." }, { status: 413 });
  const h = { id: request.headers.get("webhook-id"), timestamp: request.headers.get("webhook-timestamp"), signature: request.headers.get("webhook-signature") };
  if (!secret || !verifyWebhook(raw, h, secret)) return NextResponse.json({ error: "Ongeldige handtekening." }, { status: 401 });
  const { error } = await adminClient().from("media_webhook_events").insert({ id: String(h.id).slice(0, 200), provider: "higgsfield" });
  if (error?.code === "23505") return NextResponse.json({ ok: true, duplicate: true });
  if (error) return NextResponse.json({ error: "Tijdelijk niet beschikbaar." }, { status: 503 });
  let requestId = "";
  try {
    requestId = String((JSON.parse(raw) as { request_id?: unknown }).request_id || "");
  } catch {
    return NextResponse.json({ ok: true });
  }
  const job = /^[\w-]{1,200}$/.test(requestId) ? await jobForProviderRequest(requestId) : null;
  if (job) {
    await adminClient().from("media_jobs").update({ next_poll_at: new Date().toISOString() }).eq("id", job.id).in("status", ["queued", "processing"]);
    after(() => advanceVideo({ ...job, next_poll_at: null }).catch(() => {}));
  }
  return NextResponse.json({ ok: true });
}
