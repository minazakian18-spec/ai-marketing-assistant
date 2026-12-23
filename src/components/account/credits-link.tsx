"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";

/** AI credits of this period (owners and admins; others simply see nothing). Loads when shown: the account menu and "Meer" only mount it while open. */
export function CreditsLink({ onClick, replace }: { onClick: () => void; replace?: boolean }) {
  const [credits, setCredits] = useState<{ total: number; used: number; remaining: number } | null>(null);
  useEffect(() => {
    void fetch("/api/ai-usage", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setCredits(d?.credits ?? null))
      .catch(() => setCredits(null));
  }, []);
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
