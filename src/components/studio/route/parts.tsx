"use client";
import { useEffect, useState } from "react";
import { FileText } from "lucide-react";
import { FacebookLogo, GmailLogo, InstagramLogo } from "@/components/brand-logos";
import { FacebookPreview, InstagramPreview, StoryPreview } from "@/components/post-wizard/previews";
import { EmailPreview } from "@/components/studio/previews";
import { isStory, platformOf, type RoutePart, type RouteStyle, type RouteTexts } from "@/lib/content-route";
import { storyPreview } from "@/lib/story-image";
import type { Profile } from "@/lib/types";

/** Name, logo and shape of every part; also used by the campaign page. */
export const PARTS: Record<RoutePart, { label: string; hint: string; icon: typeof InstagramLogo; tone: string }> = {
  instagram: { label: "Instagram-post", hint: "Foto met tekst", icon: InstagramLogo, tone: "instagram" },
  instagram_story: { label: "Instagram-story", hint: "24 uur zichtbaar", icon: InstagramLogo, tone: "story" },
  facebook: { label: "Facebook-post", hint: "Foto met tekst", icon: FacebookLogo, tone: "facebook" },
  facebook_story: { label: "Facebook-story", hint: "24 uur zichtbaar", icon: FacebookLogo, tone: "facebook" },
  email: { label: "E-mail", hint: "Naar je contacten", icon: GmailLogo, tone: "email" },
  copy: { label: "Losse tekst", hint: "Website of flyer", icon: FileText, tone: "copy" },
};

const HEX = /^#[0-9a-f]{6}$/i;
/** The first brand colour of the customer that is dark enough for white text; otherwise Mafix purple. */
export function accentOf(p: Profile) {
  const dark = (h: string) => {
    const n = parseInt(h.slice(1), 16);
    return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 < 0.6;
  };
  return (p.brandVoice?.colors || []).find((c) => HEX.test(c) && dark(c)) || "#6d28d9";
}

/** A story as it goes out: the photo with the text on it, drawn a moment after the last change. */
function Story({ part, name, text, photo, style, accent }: { part: "instagram_story" | "facebook_story"; name: string; text: string; photo: string; style: RouteStyle; accent: string }) {
  const [image, setImage] = useState("");
  useEffect(() => {
    let live = true;
    const t = window.setTimeout(() => {
      storyPreview({ photo, text, style, accent })
        .then((src) => live && setImage(src))
        .catch(() => live && setImage(photo));
    }, 200);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [photo, text, style, accent]);
  return <StoryPreview platform={platformOf(part)} name={name} photo={image || photo || undefined} />;
}

/** One part as it will really look. `ready` = the picture already has the text of the story on it. */
export function PartPreview({ part, texts, photo, style, profile, ready = false }: { part: RoutePart; texts: RouteTexts; photo: string; style: RouteStyle; profile: Profile; ready?: boolean }) {
  const name = profile.name || "";
  if (isStory(part)) return ready ? <StoryPreview platform={platformOf(part)} name={name} photo={photo} /> : <Story part={part} name={name} text={texts[part]?.text || ""} photo={photo} style={style} accent={accentOf(profile)} />;
  if (part === "instagram") return <InstagramPreview name={name} photo={photo || undefined} caption={texts.instagram?.caption || ""} hashtags={texts.instagram?.hashtags || ""} />;
  if (part === "facebook") return <FacebookPreview name={name} photo={photo || undefined} caption={texts.facebook?.caption || ""} hashtags="" />;
  if (part === "email") return <EmailPreview sender={name} subject={texts.email?.subject || ""} preview={texts.email?.preview || ""} body={texts.email?.body || ""} cta={texts.email?.cta || ""} photo={photo || undefined} />;
  return (
    <div className="mr-copy" aria-label="Voorbeeld van je tekst">
      <strong>{texts.copy?.title}</strong>
      <p>{texts.copy?.body}</p>
    </div>
  );
}
