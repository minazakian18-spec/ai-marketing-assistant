import { NextResponse } from "next/server";
import { workspace, failure, limited } from "@/lib/server/access";
import { listVoices } from "@/lib/server/elevenlabs";

// ElevenLabs' default voices (licensed for commercial use on a paid plan).
// Listing them is free; preview samples are ElevenLabs' own short clips.
export async function GET() {
  try {
    const auth = await workspace();
    await limited("media-voices:" + auth.user.id, 30);
    return NextResponse.json({ voices: await listVoices() }, { headers: { "Cache-Control": "private, max-age=600" } });
  } catch (e) {
    return failure(e);
  }
}
