"use client";
import { createContext, useContext, type ReactNode } from "react";
import type { GoogleReview } from "@/lib/reviews/google";
import { call } from "./live-card-call";

/**
 * The actions a review card and "Beantwoord met Mavix" perform. Real accounts
 * use Mavix' API (Google stays the source of truth); test mode passes a local
 * implementation so the same screens can be tried without Google.
 */
export type ReviewApi = {
  suggest: (id: string) => Promise<string>;
  improve: (id: string, draft: string, style?: string) => Promise<string>;
  reply: (id: string, comment: string, onlyIfUnanswered?: boolean) => Promise<{ reply: GoogleReview["reply"]; skipped?: boolean }>;
  removeReply: (id: string) => Promise<void>;
  /** Removes a reply Mavix prepared for approval ("Overslaan"). */
  skipDraft: (id: string) => Promise<void>;
};

const path = (id: string) => `/api/reviews/${encodeURIComponent(id)}`;

export const httpReviewApi: ReviewApi = {
  suggest: async (id) => (await call<{ text: string }>(path(id) + "/suggest", { method: "POST", body: "{}" })).text,
  improve: async (id, draft, style) => (await call<{ text: string }>(path(id) + "/improve", { method: "POST", body: JSON.stringify({ draft, ...(style ? { style } : {}) }) })).text,
  reply: (id, comment, onlyIfUnanswered) => call(path(id) + "/reply", { method: "PUT", body: JSON.stringify({ comment, ...(onlyIfUnanswered ? { onlyIfUnanswered: true } : {}) }) }),
  removeReply: async (id) => {
    await call(path(id) + "/reply", { method: "DELETE" });
  },
  skipDraft: async (id) => {
    await call(path(id) + "/draft", { method: "DELETE" });
  },
};

const Context = createContext<ReviewApi>(httpReviewApi);
export const useReviewApi = () => useContext(Context);
export function ReviewApiProvider({ api, children }: { api: ReviewApi; children: ReactNode }) {
  return <Context.Provider value={api}>{children}</Context.Provider>;
}
