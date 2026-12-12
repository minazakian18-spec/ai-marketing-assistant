"use client";
import Link from "next/link";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Megaphone } from "lucide-react";
import { useWorkspace } from "@/components/workspace-provider";
import { campaignSummary } from "@/lib/campaigns";
import { PageLayout } from "@/components/page-layout";
import { AllContent } from "@/components/studio/all-content";
import { IdeasBoard } from "@/components/studio/ideas-board";
import { NotesBoard } from "@/components/studio/notes-board";
import { CampaignBuilder } from "@/components/studio/campaign-builder";
import { QuickCreate } from "@/components/studio/quick-create";
import { studioTab, STUDIO_TABS, type StudioTab } from "@/lib/quick-create";
import "../../studio.css";

// Content Studio: the one place where content is made. Tabs in the URL (so
// links and the back button work), in working order: Snel maken, Alles in
// één keer, Ideeën, Video Studio (its own page), Alle content, Notities. All
// tabs read the same workspace records as the calendar and E-mail; nothing
// is a separate copy. Social media only shows results.

function Campaigns() {
  const { data } = useWorkspace();
  const list = data.campaigns || [];
  return (
    <>
      <CampaignBuilder />
      {list.length > 0 && (
        <section className="st2-panel sx-campaigns" aria-labelledby="sx-camps">
          <div className="st2-panel-head">
            <h2 id="sx-camps">Eerder gemaakt</h2>
          </div>
          <ul className="st2-items">
            {list.slice(0, 20).map((c) => {
              const s = campaignSummary(data, c);
              return (
                <li key={c.id}>
                  <Link href={"/studio/campagne?id=" + c.id} className="st2-item">
                    <span className="st2-thumb">
                      <Megaphone size={16} aria-hidden="true" />
                    </span>
                    <span className="st2-item-main">
                      <strong>{c.title}</strong>
                      <span>{c.goal}</span>
                    </span>
                    <span className="st2-item-meta">
                      <span className="st2-status is-draft">
                        {s.total} {s.total === 1 ? "onderdeel" : "onderdelen"}
                      </span>
                      <small>
                        {s.approved + s.scheduled} van {s.total} goedgekeurd of ingepland
                      </small>
                    </span>
                    <ArrowRight size={15} className="st2-channel-go" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}

function Studio() {
  const { data, ready } = useWorkspace();
  const tab = studioTab(useSearchParams().get("tab"));
  const count: Partial<Record<StudioTab, number>> = { ideeen: (data.ideas || []).filter((i) => !i.usedAt).length, notities: (data.notes || []).length };

  return (
    <PageLayout
      title="Content Studio"
      subtitle="Maak, bewaar en plan al je content."
      className="st2 sx"
    >
      <nav className="ws-tabs sx-tabs" aria-label="Content Studio onderdelen">
        {STUDIO_TABS.map((t) =>
          t.id === "video" ? (
            <Link key={t.id} href="/media">Video Studio</Link>
          ) : (
            <Link key={t.id} href={t.id === "maken" ? "/studio" : "/studio?tab=" + t.id} aria-current={tab === t.id ? "page" : undefined} scroll={false}>
              {t.label}
              {!!count[t.id] && <span className="st2-count">{count[t.id]}</span>}
            </Link>
          ),
        )}
      </nav>
      {!ready ? <p role="status">Content Studio laden…</p> : tab === "ideeen" ? <IdeasBoard /> : tab === "notities" ? <NotesBoard /> : tab === "in-een" ? <Campaigns /> : tab === "alles" ? <AllContent /> : <QuickCreate />}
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
