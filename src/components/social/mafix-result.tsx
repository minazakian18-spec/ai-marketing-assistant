"use client";
import { apiFetch, lastAnswer } from "@/lib/api-cache";
import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { CONTENT_GOALS, type ContentGoal, type MemoryView } from "@/lib/content-memory";

// "Resultaat met Mafix": the content goal, posts Mafix placed against the
// other posts, follower change since Mafix first measured, and what Mafix
// learned (the summary every AI generation receives). Measured numbers only.

const nf = new Intl.NumberFormat("nl-NL");
const day = (iso: string) => new Date(iso).toLocaleDateString("nl-NL", { day: "numeric", month: "long", timeZone: "Europe/Amsterdam" });
const NAME = { instagram: "Instagram", facebook: "Facebook" } as const;

export function MafixResult({ refreshKey }: { refreshKey: string }) {
  const [view, setView] = useState<MemoryView | null>(() => lastAnswer<MemoryView>("/api/social/memory") ?? null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    let live = true;
    apiFetch("/api/social/memory")
      .then(async (r) => {
        const body = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(typeof body.error === "string" ? body.error : "Resultaat met Mafix kon niet worden geladen.");
        if (live) setView(body as MemoryView);
      })
      .catch((e) => live && setError(e instanceof Error ? e.message : "Resultaat met Mafix kon niet worden geladen."));
    return () => {
      live = false;
    };
  }, [refreshKey]);

  async function choose(goal: ContentGoal) {
    if (!view || goal === view.goal || saving) return;
    setSaving(true);
    setNote("");
    try {
      const r = await fetch("/api/social/memory", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ goal }) });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(r.status === 403 ? "Alleen eigenaars en beheerders kunnen het doel wijzigen." : typeof body.error === "string" ? body.error : "Je doel kon niet worden opgeslagen.");
      setView({ ...view, goal });
      setNote("Doel opgeslagen. Mafix schrijft hier voortaan op.");
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Je doel kon niet worden opgeslagen.");
    } finally {
      setSaving(false);
    }
  }

  if (error)
    return (
      <section className="si-panel" aria-labelledby="mx-title">
        <h2 id="mx-title">Resultaat met Mafix</h2>
        <p className="si-muted">{error}</p>
      </section>
    );
  if (!view)
    return (
      <div aria-busy="true">
        <div className="ui-skeleton si-skeleton" />
      </div>
    );
  if (!view.available)
    return (
      <section className="si-panel" aria-labelledby="mx-title">
        <h2 id="mx-title">Resultaat met Mafix</h2>
        <p className="si-muted">Resultaat met Mafix is nog niet beschikbaar voor je account.</p>
      </section>
    );

  const r = view.result;
  const stats = [
    { id: "followers", show: !!r?.followers.length },
    { id: "posts", show: true },
  ];
  if (view.goal === "engagement") stats.reverse();
  return (
    <section className="si-panel mx" aria-labelledby="mx-title">
      <div className="si-panel-head">
        <h2 id="mx-title">
          <Sparkles size={16} aria-hidden="true" /> Resultaat met Mafix
        </h2>
        <div className="mx-goal" role="radiogroup" aria-label="Je doel">
          <span>Doel</span>
          {CONTENT_GOALS.map((g) => (
            <button key={g.id} type="button" role="radio" aria-checked={view.goal === g.id} className={"si-channel" + (view.goal === g.id ? " is-on" : "")} onClick={() => void choose(g.id)} disabled={saving}>
              {g.label}
            </button>
          ))}
        </div>
      </div>
      {note && (
        <p className="si-muted" role="status">
          {note}
        </p>
      )}
      <div className="mx-stats">
        {stats.map((s) =>
          !s.show ? null : s.id === "followers" ? (
            <div key="followers" className="mx-stat">
              <span>Volgers</span>
              {r!.followers.map((f) => (
                <p key={f.platform}>
                  <strong>
                    {f.change > 0 ? "+" : ""}
                    {nf.format(f.change)}
                  </strong>{" "}
                  op {NAME[f.platform]} sinds {day(f.firstAt)} ({nf.format(f.first)} → {nf.format(f.latest)})
                </p>
              ))}
            </div>
          ) : (
            <div key="posts" className="mx-stat">
              <span>Interactie per post (90 dagen)</span>
              {r && r.mafix.posts > 0 ? (
                <>
                  <p>
                    <strong>{nf.format(r.mafix.avg)}</strong> bij {r.mafix.posts} {r.mafix.posts === 1 ? "post" : "posts"} geplaatst met Mafix
                    {r.reach.mafix != null ? `, bereik ${nf.format(r.reach.mafix)}` : ""}
                  </p>
                  <p>
                    <strong>{nf.format(r.other.avg)}</strong> bij {r.other.posts} andere {r.other.posts === 1 ? "post" : "posts"}
                    {r.reach.other != null ? `, bereik ${nf.format(r.reach.other)}` : ""}
                  </p>
                  {r.difference != null && (
                    <p className="mx-diff">
                      Posts met Mafix krijgen gemiddeld {Math.abs(r.difference)}% {r.difference >= 0 ? "meer" : "minder"} interactie.
                    </p>
                  )}
                </>
              ) : (
                <p className="si-muted">Nog geen posts die Mafix heeft geplaatst in de laatste 90 dagen. Plaats via Content Studio om het verschil te zien.</p>
              )}
            </div>
          ),
        )}
      </div>
      <div className="mx-learned">
        <h3>Wat Mafix heeft geleerd</h3>
        {view.summary.length ? (
          <ul>
            {view.summary.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        ) : (
          <p className="si-muted">Mafix leert zodra er genoeg posts zijn om te vergelijken.</p>
        )}
        <p className="si-muted">Mafix gebruikt dit en je doel bij elke tekst die je laat maken.</p>
      </div>
    </section>
  );
}
