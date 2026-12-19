"use client";
import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { DashboardCustomizer, DraggableBlock, useDashboardLayout } from "@/components/dashboard/customize";
import { visibleBlocks, type DashboardBlock } from "@/lib/dashboard-layout";
import { AgentSurface } from "@/components/agent/agent-surface";
import { PageLayout } from "@/components/page-layout";
import { Overview } from "@/components/dashboard/overview";
import { ChannelSnapshots } from "@/components/dashboard/channel-snapshots";
import { DashboardTodos } from "@/components/dashboard/todos";
import { UpcomingPlanning, type PlanItem } from "@/components/dashboard/upcoming-planning";
import { useWorkspace } from "@/components/workspace-provider";
import { completion } from "@/lib/brand-strategy";
import { useConnections } from "@/lib/use-connections";
import { DASHBOARD_INTRO, dashboardGreeting, emailDashboardItems, localDashboardItems } from "@/lib/dashboard-data";
import { buildTodos } from "@/lib/dashboard-todos";
import "../../dashboard-agent.css";

export default function Dashboard() {
  const { data, ready } = useWorkspace();
  const { status, loaded, connections } = useConnections();
  const [layout, setLayout] = useDashboardLayout();
  const [customizing, setCustomizing] = useState(false);
  if (!ready)
    return (
      // No date yet: the server renders in another time zone than the
      // browser. A blank line keeps the header the same height.
      <PageLayout title="Welkom" subtitle={DASHBOARD_INTRO} className="dash">
        <div aria-busy="true">
          <p className="sr-only" role="status">
            Dashboard laden…
          </p>
          <div className="ui-skeleton dash-skeleton-hero" />
          <div className="dash-skeleton-row">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="ui-skeleton" />
            ))}
          </div>
        </div>
      </PageLayout>
    );

  const now = new Date();
  const today = now.toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long" }).replace(/^./, (c) => c.toUpperCase());
  const week = now.getTime() + 7 * 86400000;
  const campaigns = data.email?.campaigns || [];
  const items = [...localDashboardItems(data.posts), ...emailDashboardItems(campaigns)];
  const upcoming = items.filter((i) => i.status === "scheduled" && new Date(i.date) > now);
  const planned: PlanItem[] = upcoming.map((i) => ({ id: i.id, title: i.title, at: i.date, source: i.channel, href: i.href }));
  const failed = items.filter((i) => i.status === "blocked" || i.status === "failed");
  const review = items.filter((i) => i.status === "review");

  const todos = buildTodos({
    // The same score as Brand Hub shows, so both places agree.
    brandScore: completion(data.profile).percent,
    review: { count: review.length, href: review[0]?.href || "/studio/maken" },
    failed: { count: failed.length, href: failed[0]?.href || "/calendar" },
    campaigns: campaigns.length,
    plannedThisWeek: upcoming.filter((i) => new Date(i.date).getTime() <= week).length,
    status: loaded ? status : undefined,
    issue: (provider) => connections.find((c) => c.provider === provider)?.issue,
  });

  // A render function (not a component), so blocks keep their state across renders.
  function block(id: DashboardBlock) {
    switch (id) {
      case "agent":
        return <AgentSurface />;
      case "overview":
        return <Overview workspace={data} />;
      case "todos":
        return <DashboardTodos todos={todos} />;
      case "channels":
        return <ChannelSnapshots posts={data.posts || []} reviewsConnected={status("google_business") === "connected"} />;
      case "planning":
        return <UpcomingPlanning content={planned} calendarConnected={status("google_calendar") === "connected"} />;
    }
  }

  return (
    // The greeting follows the active workspace (its profile name), so it changes with a workspace switch.
    <PageLayout
      title={dashboardGreeting(data.profile.name, data.account.firstName)}
      subtitle={today + " · " + DASHBOARD_INTRO}
      className="dash"
      icon={
        <span className="page-header-icon dash-logo" aria-hidden="true">
          {data.profile.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={data.profile.logo} alt="" />
          ) : (
            <span>{(data.profile.name || data.account.firstName || "M").trim().charAt(0).toUpperCase()}</span>
          )}
        </span>
      }
      actions={
        <button type="button" className="button secondary" aria-expanded={customizing} aria-controls="dash-custom" onClick={() => setCustomizing(!customizing)}>
          <SlidersHorizontal size={15} aria-hidden="true" />
          Aanpassen
        </button>
      }
    >
      {customizing && (
        <div id="dash-custom">
          <DashboardCustomizer layout={layout} onChange={setLayout} onClose={() => setCustomizing(false)} />
        </div>
      )}
      {visibleBlocks(layout).map((id) => (
        <DraggableBlock key={id} id={id} layout={layout} onChange={setLayout}>
          {block(id)}
        </DraggableBlock>
      ))}
      {!visibleBlocks(layout).length && !customizing && (
        <p className="dash-custom-empty">
          Je hebt alle blokken verborgen.{" "}
          <button type="button" className="text-link" onClick={() => setCustomizing(true)}>
            Dashboard aanpassen
          </button>
        </p>
      )}
    </PageLayout>
  );
}
