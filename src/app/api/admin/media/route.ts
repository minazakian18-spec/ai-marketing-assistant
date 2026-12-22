import { NextResponse } from "next/server";
import { platformAdmin, failure, limited, sameOrigin, HttpError } from "@/lib/server/access";
import { adminClient } from "@/lib/server/supabase";
import { mediaAdminOverview } from "@/lib/server/media-admin";
import { saveMediaSettings } from "@/lib/server/media-credits";
import { higgsfieldConfigured } from "@/lib/server/higgsfield";
import { elevenConfigured } from "@/lib/server/elevenlabs";
import { mergeAvailable } from "@/lib/server/media-merge";
import { DEFAULT_MEDIA_SETTINGS, type MediaSettings } from "@/lib/media-pricing";

const json = { headers: { "Cache-Control": "private, no-store" } };

// Video & Voice for Mafix administrators: settings, costs, credits and
// warnings. Registered data only; provider keys are never returned.
export async function GET() {
  try {
    const { user } = await platformAdmin();
    await limited("admin-media:" + user.id, 60);
    const data = await mediaAdminOverview();
    return NextResponse.json({ ...data, providers: data.ready ? data.providers : [], keys: { higgsfield: higgsfieldConfigured(), elevenlabs: elevenConfigured(), webhook: !!process.env.HF_WEBHOOK_SECRET, ffmpeg: mergeAvailable() } }, json);
  } catch (e) {
    return failure(e);
  }
}

// Saves the provisional settings (credits per plan, price per credit,
// margin, limits, on/off). Audited; nothing else changes.
export async function PUT(request: Request) {
  try {
    sameOrigin(request);
    const { user } = await platformAdmin({ sensitive: true });
    await limited("admin-media-save:" + user.id, 20);
    const body = (await request.json().catch(() => null)) as Partial<MediaSettings> | null;
    if (!body || typeof body !== "object") throw new HttpError(400, "Ongeldige instellingen.");
    const pick = Object.fromEntries(Object.keys(DEFAULT_MEDIA_SETTINGS).map((k) => [k, (body as Record<string, unknown>)[k]])) as MediaSettings;
    await saveMediaSettings(pick, user.id);
    await adminClient().from("audit_logs").insert({ workspace_id: null, actor_id: user.id, event: "media_settings_saved" + (pick.enabled ? ":on" : ":off") });
    return NextResponse.json({ ok: true }, json);
  } catch (e) {
    return failure(e);
  }
}
