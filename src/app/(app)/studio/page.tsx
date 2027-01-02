"use client";
import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Megaphone } from "lucide-react";
import { useWorkspace } from "@/components/workspace-provider";
import { campaignSummary } from "@/lib/campaigns";
import { PageLayout } from "@/components/page-layout";
import { AllContent } from "@/components/studio/all-content";
import { IdeasBoard } from "@/components/studio/ideas-board";
import { NotesBoard } from "@/components/studio/notes-board";
import { PARTS } from "@/components/studio/route/parts";
import { MakeTab } from "@/components/studio/route/make";
import { studioTab, STUDIO_TABS } from "@/lib/quick-create";
import "../../studio.css";

// Content Studio: the one place where content is made. Three tabs in the URL
// (so links and the back button work): Maken (one route of five steps),
// Ideeën (with the notes) and Mijn content. All tabs read the same workspace
// records as the calendar and E-mail; nothing is a separate copy.

function Together() {
  const { data } = useWorkspace();
  const list = data.campaigns || [];
  if (!list.length) return null;
  return (
    <section className="st2-panel sx-campaigns" aria-labelledby="sx-camps">
      <div className="st2-panel-head">
        <h2 id="sx-camps">Samen gemaakt</h2>
      </div>
      <ul className="st2-items">
        {list.slice(0, 20).map((c) => {
          const s = campaignSummary(data, c);
          return (
            <li key={c.id}>
              <Link href={c.route && !c.route.done ? "/studio?maak=" + c.id : "/studio/campagne?id=" + c.id} className="st2-item">
                <span className="st2-thumb">
                  {c.route?.photo ? (
                    // eslint-disable-next-line @next/next/no-img-element -- thumbnail
                    <img src={c.route.photo} alt="" />
                  ) : (
                    <Megaphone size={16} aria-hidden="true" />
                  )}
                </span>
                <span className="st2-item-main">
                  <strong>{c.title}</strong>
                  <span>{c.route ? c.route.parts.map((p) => PARTS[p].label).join(", ") : c.goal}</span>
                </span>
                <span className="st2-item-meta">
                  <span className="st2-status is-draft">{s.total ? s.total + (s.total === 1 ? " onderdeel" : " onderdelen") : "Begonnen"}</span>
                  {s.total > 0 && (
                    <small>
                      {s.approved + s.scheduled + s.done} van {s.total} ingepland of geplaatst
                    </small>
                  )}
                </span>
                <ArrowRight size={15} className="st2-channel-go" aria-hidden="true" />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Studio() {
  const { data, ready } = useWorkspace();
  const tab = studioTab(useSearchParams().get("tab"));
  // "Maken" in the menu always starts something new, also halfway a route (that one is saved).
  const [fresh, setFresh] = useState(0);
  const ideas = (data.ideas || []).filter((i) => !i.usedAt).length;
  const notes = (data.notes || []).length;
  const inIdeas = tab === "ideeen" || tab === "notities";

  return (
    <PageLayout title="Content Studio" subtitle="Maak in één keer je posts, stories en e-mail." className="st2 sx">
      <nav className="ws-tabs sx-tabs" aria-label="Content Studio onderdelen">
        {STUDIO_TABS.map((t) => (
          <Link key={t.id} href={t.id === "maken" ? "/studio" : "/studio?tab=" + t.id} aria-current={tab === t.id || (t.id === "ideeen" && inIdeas) ? "page" : undefined} scroll={false} onClick={() => t.id === "maken" && setFresh((n) => n + 1)}>
            {t.label}
            {t.id === "ideeen" && ideas > 0 && <span className="st2-count">{ideas}</span>}
          </Link>
        ))}
      </nav>
      {inIdeas && (
        <nav className="sx-sub" aria-label="Ideeën of notities">
          <Link href="/studio?tab=ideeen" aria-current={tab === "ideeen" ? "page" : undefined} scroll={false}>
            Ideeën
          </Link>
          <Link href="/studio?tab=notities" aria-current={tab === "notities" ? "page" : undefined} scroll={false}>
            Notities {notes > 0 && <span className="st2-count">{notes}</span>}
          </Link>
        </nav>
      )}
      {!ready ? (
        <p role="status">Content Studio laden…</p>
      ) : tab === "ideeen" ? (
        <IdeasBoard />
      ) : tab === "notities" ? (
        <NotesBoard />
      ) : tab === "alles" ? (
        <>
          <AllContent />
          <Together />
        </>
      ) : (
        <MakeTab key={fresh} />
      )}
    </PageLayout>
  );
}

export default function StudioPage() {
  return (
    <Suspense fallback={<p role="status">Content Studio laden…</p>}>
      <Studio />
    </Suspense>
  );
}
