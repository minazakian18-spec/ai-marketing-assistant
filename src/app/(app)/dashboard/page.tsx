"use client";
import { useEffect, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { DashboardCustomizer, DraggableBlock, useDashboardLayout } from "@/components/dashboard/customize";
import { shownKpis, moveKpiTo, visibleBlocks, type DashboardBlock, type KpiCard } from "@/lib/dashboard-layout";
import { PageLayout } from "@/components/page-layout";
import { useMobile } from "@/components/mobile/use-mobile";
import { useWorkspace } from "@/components/workspace-provider";
import { completion } from "@/lib/brand-strategy";
import { useConnections } from "@/lib/use-connections";
import { useInboxUnreadState } from "@/lib/use-inbox-unread";
import { isBrowserDemo } from "@/lib/demo";
import { dashboardGreeting, emailDashboardItems, localDashboardItems } from "@/lib/dashboard-data";
import { buildTodos } from "@/lib/dashboard-todos";
import { DEFAULT_PERIOD, PERIOD_KEY, PERIODS, isPeriod, type PeriodId } from "@/lib/dashboard-metrics";
import { useSource } from "@/components/dashboard/sources";
import {
  AdsWidget, AgentWidget, AttentionWidget, ContactsWidget, ContentWidget, DashProvider, EmailWidget, InboxWidget,
  KpiRow, PagesWidget, PlanningWidget, ReviewsWidget, SearchWidget, SocialWidget, SourcesWidget, WebsiteWidget, type DashContext, type InsightsData,
} from "@/components/dashboard/widgets";
import "../../dashboard-agent.css";
import "../../dashboard-widgets.css";

/** The global reporting period, remembered in this browser. */
function usePeriod() {
  const [period, setPeriod] = useState<PeriodId>(DEFAULT_PERIOD);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(PERIOD_KEY);
      if (isPeriod(saved)) setPeriod(saved);
    } catch {
      /* storage blocked */
    }
  }, []);
  const update = (p: PeriodId) => {
    setPeriod(p);
    try {
      localStorage.setItem(PERIOD_KEY, p);
    } catch {
      /* storage blocked */
    }
  };
  return [period, update] as const;
}

export default function Dashboard() {
  const { data, ready } = useWorkspace();
  const { status, loaded, connections, error: connectionsError } = useConnections();
  const [layout, setLayout] = useDashboardLayout();
  const mobile = useMobile();
  const [customizing, setCustomizing] = useState(false);
  const [period, setPeriod] = usePeriod();
  const [dragKpi, setDragKpi] = useState<KpiCard | null>(null);
  const inbox = useInboxUnreadState();
  // The phone shows 0 until the first answer; in demo mode the hook never fetches.
  const unread = isBrowserDemo() ? null : (inbox.count ?? (mobile ? 0 : null));
  // One shared, measured read for KPIs, SEO, reviews and e-mail (Codex's /api/dashboard).
  const insights = useSource<InsightsData>("/api/dashboard");
  const blocks = visibleBlocks(layout);
  // On a phone you see one block at a time: what needs attention goes first.
  const shown = mobile && blocks.includes("todos") ? (["todos", ...blocks.filter((id) => id !== "todos")] as typeof blocks) : blocks;
  const shownKey = shown.join();
  const [visibleCache, setVisibleCache] = useState({ key: "", set: new Set<string>() });
  if (visibleCache.key !== shownKey) setVisibleCache({ key: shownKey, set: new Set<string>(shown) });
  const visible = visibleCache.key === shownKey ? visibleCache.set : new Set<string>(shown);

  if (!ready)
    return (
      <PageLayout title="Dashboard" className="dash dv">
        <div aria-busy="true" className="dv-grid">
          <p className="sr-only" role="status">Dashboard laden…</p>
          <div className="ui-skeleton dv-skel-kpis" />
        </div>
      </PageLayout>
    );

  const now = new Date();
  const week = now.getTime() + 7 * 86400000;
  const campaigns = data.email?.campaigns || [];
  const items = [...localDashboardItems(data.posts), ...emailDashboardItems(campaigns)];
  const upcoming = items.filter((i) => i.status === "scheduled" && new Date(i.date) > now).sort((a, b) => a.date.localeCompare(b.date));
  const failed = items.filter((i) => i.status === "blocked" || i.status === "failed");
  const review = items.filter((i) => i.status === "review");
  const todos = buildTodos({
    brandScore: completion(data.profile).percent,
    review: { count: review.length, href: review[0]?.href || "/studio/maken" },
    failed: { count: failed.length, href: failed[0]?.href || "/calendar", name: failed[0]?.title },
    campaigns: campaigns.length,
    plannedThisWeek: upcoming.filter((i) => new Date(i.date).getTime() <= week).length,
    status: loaded ? status : undefined,
    issue: (provider) => connections.find((c) => c.provider === provider)?.issue,
  });
  const ctx: DashContext = {
    period,
    data,
    insights,
    status: (p) => (isBrowserDemo() ? "disconnected" : loaded ? status(p) : "unknown"),
    unread,
    unreadState: isBrowserDemo() ? "demo" : unread !== null ? "ok" : inbox.failed ? "error" : "loading",
    unreachable: !mobile && !loaded && !!connectionsError,
    todos,
    visible,
  };

  // A render function (not a component), so widgets keep their state across renders.
  function block(id: DashboardBlock) {
    switch (id) {
      case "overview":
        return <KpiRow order={shownKpis(layout)} onDragStart={mobile ? undefined : setDragKpi} onDropOn={(target) => dragKpi && setLayout(moveKpiTo(layout, dragKpi, target))} />;
      case "todos":
        return <AttentionWidget />;
      case "website":
        return <WebsiteWidget />;
      case "sources":
        return <SourcesWidget />;
      case "pages":
        return <PagesWidget />;
      case "search":
        return <SearchWidget />;
      case "channels":
        return <SocialWidget />;
      case "reviews":
        return <ReviewsWidget />;
      case "ads":
        return <AdsWidget />;
      case "email":
        return <EmailWidget />;
      case "content":
        return <ContentWidget />;
      case "planning":
        return <PlanningWidget items={upcoming.filter((i) => new Date(i.date).getTime() <= week).map((i) => ({ id: i.id, title: i.title, at: i.date, source: i.channel, href: i.href }))} />;
      case "inbox":
        return <InboxWidget />;
      case "contacts":
        return <ContactsWidget />;
      case "agent":
        return <AgentWidget />;
    }
  }

  return (
    // The greeting follows the active workspace (its profile name), so it changes with a workspace switch.
    <PageLayout
      title={dashboardGreeting(data.profile.name, data.account.firstName)}
      mobileTitle="Dashboard"
      subtitle={"Je resultaten — " + (PERIODS.find((p) => p.id === period)?.label ?? "").toLowerCase()}
      className="dash dv"
      actions={
        <>
          <label className="dv-period-select">
            <span className="sr-only">Rapportageperiode</span>
            <select value={period} onChange={(e) => isPeriod(e.target.value) && setPeriod(e.target.value)}>
              {PERIODS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </label>
          <button type="button" className="button secondary" aria-expanded={customizing} aria-controls="dash-custom" onClick={() => setCustomizing(!customizing)}>
            <SlidersHorizontal size={15} aria-hidden="true" />
            Aanpassen
          </button>
        </>
      }
    >
      {customizing && (
        <div id="dash-custom">
          <DashboardCustomizer layout={layout} onChange={setLayout} onClose={() => setCustomizing(false)} />
        </div>
      )}
      <DashProvider value={ctx}>
        <div className="dv-grid">
          {shown.map((id) => (
            <DraggableBlock key={id} id={id} layout={layout} onChange={setLayout}>
              {block(id)}
            </DraggableBlock>
          ))}
        </div>
      </DashProvider>
      {!shown.length && !customizing && (
        <p className="dash-custom-empty">
          Je hebt alle widgets verborgen.{" "}
          <button type="button" className="text-link" onClick={() => setCustomizing(true)}>
            Dashboard aanpassen
          </button>
        </p>
      )}
    </PageLayout>
  );
}
