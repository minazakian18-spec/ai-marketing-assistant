import "server-only";
import { decrypt, encrypt, hash } from "./crypto";
import { HttpError } from "./access";
import type { VideoInput } from "../media-models";

const QUOTE_MS = 5 * 60_000;
const context = (workspaceId: string, userId: string) => `media-quote:${workspaceId}:${userId}`;
type Quote = { expires: number; input: string; credits: number };

export function issueVideoQuote(workspaceId: string, userId: string, input: VideoInput, credits: number, now = Date.now()) {
  const expires = now + QUOTE_MS;
  return { quote: encrypt({ expires, input: hash(JSON.stringify(input)), credits }, context(workspaceId, userId)), expiresAt: new Date(expires).toISOString() };
}

export function confirmedVideoCredits(workspaceId: string, userId: string, input: VideoInput, token: unknown, now = Date.now()) {
  let value: Quote | undefined;
  if (typeof token === "string" && token.length <= 2048) {
    try { value = decrypt<Quote>(token, context(workspaceId, userId)); } catch { /* Invalid or unrelated quote. */ }
  }
  if (!value || value.expires <= now || value.input !== hash(JSON.stringify(input))) {
    throw new HttpError(409, "De prijsopgave is verlopen of de instellingen zijn gewijzigd. Vraag een nieuwe prijsopgave aan.");
  }
  return value.credits;
}
