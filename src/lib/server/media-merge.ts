import "server-only";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { HttpError } from "./access";

// Puts a voice-over under a video with FFmpeg, in a separate process (no
// shell, fixed arguments, own temp folder, time limit). Only when the server
// has FFmpeg (FFMPEG_PATH); otherwise the studio says so and offers the
// video and the voice-over separately. No provider, no credits.

export const mergeAvailable = () => !!process.env.FFMPEG_PATH;
const TIMEOUT_MS = 120_000;

function run(bin: string, args: string[]) {
  return new Promise<void>((resolve, reject) => {
    const p = spawn(bin, args, { stdio: ["ignore", "ignore", "pipe"], windowsHide: true, timeout: TIMEOUT_MS });
    let err = "";
    p.stderr.on("data", (c: Buffer) => {
      err = (err + c.toString()).slice(-2000);
    });
    p.on("error", () => reject(new HttpError(503, "Samenvoegen is op deze server niet beschikbaar.")));
    p.on("close", (code, signal) => {
      if (code === 0) return resolve();
      console.error(JSON.stringify({ event: "ffmpeg_failed", code, signal, tail: err.slice(-300) }));
      reject(new HttpError(signal ? 504 : 422, signal ? "Samenvoegen duurde te lang." : "Deze video en voice-over konden niet worden samengevoegd."));
    });
  });
}

/** Arguments only, so they can be tested without FFmpeg. */
export function mergeArgs(video: string, voice: string, out: string, o: { keepOriginal: boolean; voiceVolume: number }) {
  const vol = Math.min(2, Math.max(0.2, o.voiceVolume)).toFixed(2);
  // apad + -shortest: the voice is padded with silence, the video length decides.
  const filter = o.keepOriginal ? `[0:a]volume=0.25[o];[1:a]volume=${vol},apad[v];[o][v]amix=inputs=2:duration=first:dropout_transition=0[a]` : `[1:a]volume=${vol},apad[a]`;
  return ["-hide_banner", "-nostdin", "-loglevel", "error", "-y", "-i", video, "-i", voice, "-filter_complex", filter, "-map", "0:v:0", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", out];
}

export async function mergeVoiceOver(video: Buffer, voice: Buffer, o: { keepOriginal: boolean; voiceVolume: number; maxBytes: number }) {
  const bin = process.env.FFMPEG_PATH;
  if (!bin) throw new HttpError(503, "Samenvoegen is op deze server nog niet ingericht.");
  const dir = await mkdtemp(path.join(tmpdir(), "mavix-merge-"));
  try {
    const v = path.join(dir, "video.mp4");
    const a = path.join(dir, "voice.mp3");
    const out = path.join(dir, "out.mp4");
    await writeFile(v, video);
    await writeFile(a, voice);
    try {
      await run(bin, mergeArgs(v, a, out, o));
    } catch (e) {
      // A video without its own sound cannot be mixed: then only the voice-over.
      if (!o.keepOriginal) throw e;
      await run(bin, mergeArgs(v, a, out, { ...o, keepOriginal: false }));
    }
    const data = await readFile(out);
    if (data.length > o.maxBytes) throw new HttpError(413, "De samengevoegde video is groter dan 50 MB.");
    return data;
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
