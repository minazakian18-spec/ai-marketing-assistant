import { CalendarDays, CheckSquare, Repeat } from "lucide-react";
import { InstagramLogo as Instagram, FacebookLogo as Facebook, GmailLogo as Mail } from "@/components/brand-logos";
import type { Entry } from "./model";

// Subtle source marker: Instagram/Mail for Mavix content, a checkbox for
// Mavix tasks, a repeat glyph for recurring Google events and a plain
// calendar glyph for other appointments.
export function EntryIcon({ entry }: { entry: Entry }) {
  if (entry.kind === "mavix")
    return entry.channel === "E-mail" ? <Mail size={11} aria-label="E-mail" /> : <SocialIcons platforms={entry.item?.platforms} size={11} />;
  if (entry.calendarId === "mavix:tasks") return <CheckSquare size={11} aria-label="Taak" />;
  if (entry.google?.recurringEventId) return <Repeat size={11} aria-label="Terugkerende afspraak" />;
  return <CalendarDays size={11} aria-label={entry.calendarId?.startsWith("mavix:") ? "Mavix-agenda" : "Google Agenda"} />;
}

/** Instagram and/or Facebook logo for a social post (Instagram when unknown). */
export function SocialIcons({ platforms, size }: { platforms?: ("instagram" | "facebook")[]; size: number }) {
  const list = platforms?.length ? platforms : ["instagram"];
  return (
    <>
      {list.includes("instagram") && <Instagram size={size} aria-label="Instagram" />}
      {list.includes("facebook") && <Facebook size={size} aria-label="Facebook" />}
    </>
  );
}
