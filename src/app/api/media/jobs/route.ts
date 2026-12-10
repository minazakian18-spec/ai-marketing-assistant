import { NextResponse } from "next/server";
import { workspace, failure, limited, sameOrigin, audit, HttpError } from "@/lib/server/access";
import { cleanVideoInput, createMerge, createVoice, listJobs, publicJob, startVideo, videoForKey, type VoiceInput } from "@/lib/server/media-jobs";
import { DEFAULT_SPEECH, type SpeechSettings } from "@/lib/server/elevenlabs";
import { confirmedVideoCredits } from "@/lib/server/media-quote";

const json = { headers: { "Cache-Control": "private, no-store" } };

// History of the workspace (newest first).
export async function GET(request: Request) {
  try {
    const auth = await workspace();
    await limited("media-jobs:" + auth.user.id, 120);
    const kind = new URL(request.url).searchParams.get("kind");
    const jobs = await listJobs(auth.workspaceId, kind === "video" || kind === "voice" || kind === "merge" ? kind : undefined);
    return NextResponse.json({ jobs }, json);
  } catch (e) {
    return failure(e);
  }
}

// Starts a paid generation. The browser sends one idempotency key per click;
// the same key never starts a second job.
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const auth = await workspace();
    await limited("media-create:" + auth.user.id, 10);
    await limited("media-create-ws:" + auth.workspaceId, 30);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const key = typeof body.idempotencyKey === "string" ? body.idempotencyKey : "";
    const ctx = { workspaceId: auth.workspaceId, userId: auth.user.id };
    if (body.kind === "video") {
      const previous = await videoForKey(ctx.workspaceId, key);
      if (previous) return NextResponse.json({ job: await publicJob(previous) }, { status: 202, ...json });
      const input = cleanVideoInput((body.input as Record<string, unknown>) || {});
      const confirmed = confirmedVideoCredits(auth.workspaceId, auth.user.id, input, body.quote);
      const job = await startVideo(ctx, input, key, typeof body.title === "string" ? body.title : undefined, confirmed);
      await audit(auth.workspaceId, auth.user.id, "media_video_started").catch(() => {});
      return NextResponse.json({ job: await publicJob(job) }, { status: 202, ...json });
    }
    if (body.kind === "voice") {
      const raw = (body.input || {}) as Record<string, unknown>;
      const s = (raw.settings || {}) as Partial<SpeechSettings>;
      const input: VoiceInput = {
        text: String(raw.text || "").slice(0, 6000),
        voiceId: String(raw.voiceId || ""),
        voiceName: typeof raw.voiceName === "string" ? raw.voiceName : undefined,
        model: String(raw.model || ""),
        language: raw.language === "en" ? "en" : "nl",
        settings: { ...DEFAULT_SPEECH, ...Object.fromEntries(Object.entries(s).filter(([k]) => k in DEFAULT_SPEECH)) } as SpeechSettings,
        parentId: typeof raw.parentId === "string" ? raw.parentId : undefined,
      };
      const job = await createVoice(ctx, input, key);
      await audit(auth.workspaceId, auth.user.id, "media_voice_created").catch(() => {});
      return NextResponse.json({ job: await publicJob(job) }, json);
    }
    if (body.kind === "merge") {
      await limited("media-merge:" + auth.workspaceId, 5);
      const raw = (body.input || {}) as Record<string, unknown>;
      const uuid = /^[0-9a-f-]{36}$/;
      if (!uuid.test(String(raw.videoFileId)) || !uuid.test(String(raw.audioFileId))) throw new HttpError(400, "Kies een video en een voice-over.");
      const job = await createMerge(ctx, { videoFileId: String(raw.videoFileId), audioFileId: String(raw.audioFileId), keepOriginal: raw.keepOriginal === true, voiceVolume: Math.min(2, Math.max(0.2, Number(raw.voiceVolume) || 1)), title: typeof raw.title === "string" ? raw.title : undefined }, key);
      await audit(auth.workspaceId, auth.user.id, "media_merge_created").catch(() => {});
      return NextResponse.json({ job: await publicJob(job) }, json);
    }
    throw new HttpError(400, "Ongeldige aanvraag.");
  } catch (e) {
    return failure(e);
  }
}
