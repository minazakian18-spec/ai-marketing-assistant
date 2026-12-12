"use client";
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
    review: { count: review.length, href: review[0]?.href || "/social?tab=assist" },
    failed: { count: failed.length, href: failed[0]?.href || "/calendar" },
    campaigns: campaigns.length,
    plannedThisWeek: upcoming.filter((i) => new Date(i.date).getTime() <= week).length,
    status: loaded ? status : undefined,
    issue: (provider) => connections.find((c) => c.provider === provider)?.issue,
  });

  return (
    // The greeting follows the active workspace (its profile name), so it changes with a workspace switch.
    <PageLayout title={dashboardGreeting(data.profile.name, data.account.firstName)} subtitle={today + " · " + DASHBOARD_INTRO} className="dash">
      <AgentSurface />
      <Overview workspace={data} />
      <DashboardTodos todos={todos} />
      <ChannelSnapshots posts={data.posts || []} reviewsConnected={status("google_business") === "connected"} />
      <UpcomingPlanning content={planned} calendarConnected={status("google_calendar") === "connected"} />
    </PageLayout>
  );
}
