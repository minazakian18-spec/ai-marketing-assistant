"use client";
import { Bookmark, Heart, MessageCircle, MoreHorizontal, Send, ThumbsUp, MessageSquare, Share2, Globe2 } from "lucide-react";

// Realistic previews of how the post will look on Instagram and Facebook.
// Display only; nothing here talks to Meta.
type Props = { name: string; photo?: string; caption: string; hashtags: string };

const handle = (name: string) =>
  (name || "jouwzaak")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9._]+/g, "")
    .slice(0, 28) || "jouwzaak";
const initial = (name: string) => (name || "M").trim().slice(0, 1).toUpperCase();

export function InstagramPreview({ name, photo, caption, hashtags }: Props) {
  return (
    <figure className="pv pv-ig" aria-label="Voorbeeld op Instagram">
      <header>
        <span className="pv-avatar pv-avatar-ig">{initial(name)}</span>
        <strong>{handle(name)}</strong>
        <MoreHorizontal size={18} aria-hidden="true" />
      </header>
      <div className="pv-media">
        {/* eslint-disable-next-line @next/next/no-img-element -- local preview of the customer's photo */}
        {photo ? <img src={photo} alt="" /> : <span className="pv-noimg">Je foto</span>}
      </div>
      <div className="pv-ig-icons" aria-hidden="true">
        <Heart size={22} />
        <MessageCircle size={22} />
        <Send size={22} />
        <Bookmark size={22} className="pv-save" />
      </div>
      <figcaption>
        <strong>{handle(name)}</strong> <span className="pv-text">{caption}</span>
        {hashtags && <span className="pv-tags">{hashtags}</span>}
      </figcaption>
    </figure>
  );
}

export function FacebookPreview({ name, photo, caption, hashtags }: Props) {
  return (
    <figure className="pv pv-fb" aria-label="Voorbeeld op Facebook">
      <header>
        <span className="pv-avatar pv-avatar-fb">{initial(name)}</span>
        <span className="pv-fb-who">
          <strong>{name || "Jouw zaak"}</strong>
          <small>
            Zojuist · <Globe2 size={11} aria-hidden="true" />
          </small>
        </span>
        <MoreHorizontal size={18} aria-hidden="true" />
      </header>
      <p className="pv-fb-text">
        {caption}
        {hashtags && <span className="pv-tags">{hashtags}</span>}
      </p>
      <div className="pv-media">
        {/* eslint-disable-next-line @next/next/no-img-element -- local preview of the customer's photo */}
        {photo ? <img src={photo} alt="" /> : <span className="pv-noimg">Je foto</span>}
      </div>
      <div className="pv-fb-actions" aria-hidden="true">
        <span>
          <ThumbsUp size={16} /> Vind ik leuk
        </span>
        <span>
          <MessageSquare size={16} /> Reageren
        </span>
        <span>
          <Share2 size={16} /> Delen
        </span>
      </div>
    </figure>
  );
}
