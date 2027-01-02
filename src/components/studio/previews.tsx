"use client";
import { ImageIcon } from "lucide-react";

// Channel previews used by the campaign builder and the campaign view.
// Visual approximations only: no photo is generated and nothing is posted.

export function Count({ value, soft, hard }: { value: string; soft?: number; hard?: number }) {
  const n = value.length;
  const over = (hard && n > hard) || (soft && n > soft);
  return (
    <small className={"cp-count" + (over ? " is-over" : "")}>
      {n}
      {hard ? ` / ${hard}` : soft ? ` (richtlijn max. ${soft})` : ""} tekens
    </small>
  );
}

export function InstagramPreview({ name, caption, hashtags, brief }: { name: string; caption: string; hashtags: string; brief?: string }) {
  return (
    <div className="cp-ig" aria-label="Voorbeeld Instagram-post">
      <div className="cp-ig-head">
        <span className="cp-ig-avatar" aria-hidden="true">
          {(name || "M").charAt(0)}
        </span>
        <strong>{name || "jouwbedrijf"}</strong>
      </div>
      <div className="cp-ig-media">
        <ImageIcon size={22} aria-hidden="true" />
        <p>{brief ? "Fotobriefing: " + brief : "Kies een foto uit je Bibliotheek bij het inplannen."}</p>
      </div>
      <p className="cp-ig-caption">
        <strong>{name || "jouwbedrijf"}</strong> {caption}
        {hashtags && <span className="cp-ig-tags"> {hashtags}</span>}
      </p>
    </div>
  );
}

export function FacebookPreview({ name, text, brief }: { name: string; text: string; brief?: string }) {
  return (
    <div className="cp-ig cp-fb" aria-label="Voorbeeld Facebook-post">
      <div className="cp-ig-head">
        <span className="cp-ig-avatar" aria-hidden="true">
          {(name || "M").charAt(0)}
        </span>
        <span>
          <strong>{name || "Jouw bedrijf"}</strong>
          <small>Facebook-pagina</small>
        </span>
      </div>
      <p className="cp-fb-text">{text}</p>
      <div className="cp-ig-media">
        <ImageIcon size={22} aria-hidden="true" />
        <p>{brief ? "Fotobriefing: " + brief : "Kies een foto uit je Bibliotheek bij het inplannen."}</p>
      </div>
    </div>
  );
}

export function StoryPreview({ name, platform, text, brief }: { name: string; platform: "instagram" | "facebook"; text: string; brief?: string }) {
  const label = platform === "instagram" ? "Instagram" : "Facebook";
  return (
    <div className={"cp-story is-" + platform} aria-label={"Voorbeeld " + label + "-story"}>
      <div className="cp-story-bar" aria-hidden="true" />
      <div className="cp-ig-head">
        <span className="cp-ig-avatar" aria-hidden="true">
          {(name || "M").charAt(0)}
        </span>
        <strong>{name || "jouwbedrijf"}</strong>
      </div>
      {text && <p className="cp-story-text">{text}</p>}
      <p className="cp-story-brief">
        <ImageIcon size={18} aria-hidden="true" />
        {brief ? "Fotobriefing: " + brief : "Kies een staande foto uit je Bibliotheek."}
      </p>
      <small className="cp-story-note">{label}-story · 9:16 · 24 uur zichtbaar</small>
    </div>
  );
}

export function EmailPreview({ sender, subject, preview, body, cta, photo }: { sender: string; subject: string; preview: string; body: string; cta: string; photo?: string }) {
  return (
    <div className="cp-mail" aria-label="Voorbeeld e-mail">
      <div className="cp-mail-env">
        <strong>{sender || "Jouw bedrijf"}</strong>
        <span>
          <b>{subject || "Onderwerp"}</b> — {preview}
        </span>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element -- the customer's own photo */}
      {photo && <img className="cp-mail-photo" src={photo} alt="" />}
      <div className="cp-mail-body">{body}</div>
      {cta && <span className="cp-mail-cta">{cta}</span>}
    </div>
  );
}
