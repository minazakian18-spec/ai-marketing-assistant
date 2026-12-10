"use client";
import Link from "next/link";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Megaphone, Plus } from "lucide-react";
import { useWorkspace } from "@/components/workspace-provider";
import { campaignSummary } from "@/lib/campaigns";
import { PageLayout } from "@/components/page-layout";
import { AllContent } from "@/components/studio/all-content";
import { IdeasBoard } from "@/components/studio/ideas-board";
import { NotesBoard } from "@/components/studio/notes-board";
import { CampaignBuilder } from "@/components/studio/campaign-builder";
import "../../studio.css";

// Content Studio: the one place for all content. Four tabs (in the URL, so
// links and the back button work): everything made so far, the ideas
// board, notes, and the campaign builder. All tabs read the same workspace
// records as the calendar, Social and E-mail; nothing is a separate copy.

const TABS = [
  { id: "alles", label: "Alle content" },
  { id: "ideeen", label: "Ideeën" },
  { id: "notities", label: "Notities" },
  { id: "campagne", label: "Campagne" },
] as const;
type Tab = (typeof TABS)[number]["id"];

function Campaigns() {
  const { data } = useWorkspace();
  const list = data.campaigns || [];
  return (
    <>
      <CampaignBuilder />
      {list.length > 0 && (
        <section className="st2-panel sx-campaigns" aria-labelledby="sx-camps">
          <div className="st2-panel-head">
            <h2 id="sx-camps">Je campagnes</h2>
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
  const raw = useSearchParams().get("tab");
  const tab: Tab = TABS.some((t) => t.id === raw) ? (raw as Tab) : "alles";
  const count: Partial<Record<Tab, number>> = { ideeen: (data.ideas || []).filter((i) => !i.usedAt).length, notities: (data.notes || []).length };

  return (
    <PageLayout
      title="Content Studio"
      subtitle="Al je content op één plek: maken, bewaren, plannen en ideeën verzamelen."
      className="st2 sx"
      actions={
        <>
          <Link href="/studio?tab=campagne" className="button secondary">
            <Megaphone size={16} />
            Campagne maken
          </Link>
          <Link href="/studio/nieuw" className="button primary">
            <Plus size={16} />
            Nieuwe content
          </Link>
        </>
      }
    >
      <nav className="ws-tabs" aria-label="Content Studio onderdelen">
        {TABS.map((t) => (
          <Link key={t.id} href={t.id === "alles" ? "/studio" : "/studio?tab=" + t.id} aria-current={tab === t.id ? "page" : undefined} scroll={false}>
            {t.label}
            {!!count[t.id] && <span className="st2-count">{count[t.id]}</span>}
          </Link>
        ))}
        <Link href="/media">Video Studio</Link>
      </nav>
      {!ready ? <p role="status">Content Studio laden…</p> : tab === "ideeen" ? <IdeasBoard /> : tab === "notities" ? <NotesBoard /> : tab === "campagne" ? <Campaigns /> : <AllContent />}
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
