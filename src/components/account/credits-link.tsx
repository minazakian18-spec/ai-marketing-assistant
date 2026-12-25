"use client";
import { apiFetch, isFresh, lastAnswer } from "@/lib/api-cache";
import Link from "next/link";
import { useEffect, useState, type MouseEvent } from "react";
import { Sparkles } from "lucide-react";

export type Credits = { total: number; used: number; remaining: number } | null;

/** AI credits of this period (owners and admins; others simply see nothing). Loads when shown: the account menu and "Meer" only mount it while open. */
export function CreditsLink({ onClick, replace, memory }: { onClick: (e: MouseEvent) => void; replace?: boolean; /** The last answer, so the block is there at once the next time. */ memory?: { current: Credits } }) {
  const [credits, setCredits] = useState<Credits>(memory?.current ?? lastAnswer<{ credits?: Credits }>("/api/ai-usage")?.credits ?? null);
  useEffect(() => {
    // Opening "Meer" again and again asks once a minute; using credits asks right away.
    if (isFresh("/api/ai-usage", 60_000)) return;
    void apiFetch("/api/ai-usage")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d?.credits ?? null)
      .catch(() => null)
      .then((c: Credits) => {
        if (memory) memory.current = c;
        setCredits(c);
      });
  }, [memory]);
  if (!credits) return null;
  return (
    <Link href="/account/ai" replace={replace} className="menu-credits" onClick={onClick}>
      <span className="menu-credits-head">
        <Sparkles size={15} aria-hidden="true" /> AI-tegoed
        <strong>
          {credits.remaining} / {credits.total}
        </strong>
      </span>
      <span className="menu-credits-bar" aria-hidden="true">
        <i style={{ width: (credits.total ? Math.min(100, (credits.remaining / credits.total) * 100) : 0) + "%" }} />
      </span>
      <small>credits over deze periode</small>
    </Link>
  );
}
