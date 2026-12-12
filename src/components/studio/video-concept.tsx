"use client";
import Link from "next/link";
import { useState } from "react";
import { Check, Download, Loader2 } from "lucide-react";
import { useWorkspace } from "@/components/workspace-provider";
import { Count } from "@/components/studio/previews";
import { mediaIdOf } from "@/lib/media-ref";
import type { Post } from "@/lib/types";
import "@/app/studio.css";

// A video from Video Studio as content in Content Studio: write the text,
// pick a moment (it then shows in the calendar) and download the video.
// Mavix does not publish video itself yet, so the owner posts it as a Reel.

export function VideoConcept({ post }: { post: Post }) {
  const { data, save } = useWorkspace();
  const [title, setTitle] = useState(post.title || post.prompt || "");
  const [caption, setCaption] = useState(post.caption || "");
  const [hashtags, setHashtags] = useState(post.hashtags || "");
  const [date, setDate] = useState(post.date || "");
  const [state, setState] = useState<"" | "saving" | "saved" | "error">("");
  const src = post.media?.[0] || "";
  const fileId = mediaIdOf(src);

  async function keep() {
    setState("saving");
    const next: Post = { ...post, title: title.trim().slice(0, 80) || post.title, caption, hashtags, date: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(date) ? date : "", updatedAt: new Date().toISOString() };
    const ok = await save({ ...data, posts: data.posts.map((p) => (p.id === post.id ? next : p)) }, "Video-concept opgeslagen");
    setState(ok ? "saved" : "error");
  }

  return (
    <div className="vc">
      <div className="vc-media">
        {src ? <video src={src} controls playsInline preload="metadata" aria-label={"Video: " + (post.title || "zonder titel")} /> : <p>De video is niet gevonden in je Bibliotheek.</p>}
      </div>
      <form
        className="vc-fields"
        onSubmit={(e) => {
          e.preventDefault();
          void keep();
        }}
      >
        <label>
          Titel
          <input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label>
          Tekst bij de video <Count value={caption} hard={2200} />
          <textarea rows={6} value={caption} maxLength={2200} onChange={(e) => setCaption(e.target.value)} placeholder="Wat wil je vertellen bij deze video?" />
        </label>
        <label>
          Hashtags
          <input value={hashtags} maxLength={400} onChange={(e) => setHashtags(e.target.value)} placeholder="#lokaal #nieuw" />
        </label>
        <label>
          Moment (optioneel)
          <input type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} />
          <small>Met een moment staat de video in je kalender, als herinnering.</small>
        </label>
        <p className="vc-note">Mavix plaatst video nog niet zelf. Download de video en plaats hem als Reel in Instagram of Facebook.</p>
        <div className="vc-actions">
          {fileId && (
            <a className="button secondary" href={`/api/library/files/${fileId}/download`}>
              <Download size={15} aria-hidden="true" /> Downloaden
            </a>
          )}
          <button type="submit" className="button primary" disabled={state === "saving"}>
            {state === "saving" ? <Loader2 size={15} className="seo-spin" aria-hidden="true" /> : <Check size={15} aria-hidden="true" />} Opslaan
          </button>
        </div>
        <p role="status" className="vc-status">
          {state === "saved" && (
            <>
              Opgeslagen. <Link href="/studio?tab=alles">Naar Alle content</Link>
            </>
          )}
          {state === "error" && "Opslaan is niet gelukt. Probeer het opnieuw."}
        </p>
      </form>
    </div>
  );
}
