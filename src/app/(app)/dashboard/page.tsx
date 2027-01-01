"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, SlidersHorizontal } from "lucide-react";
import { AddPanel, useDashboardLayout } from "@/components/dashboard/customize";
import { Sections } from "@/components/dashboard/sections";
import { DEFAULT_LAYOUT, KPI_CARDS, blockOffered, isDefaultLayout, kpiOffered, shownKpis, visibleBlocks, type DashboardLayout } from "@/lib/dashboard-layout";
import { PageLayout } from "@/components/page-layout";
import { PeriodPicker } from "@/components/period-picker";
import { MenuLayer } from "@/components/mobile/menu-layer";
import { useMobile } from "@/components/mobile/use-mobile";
import { useUnsaved } from "@/components/mobile/use-panel";
import { useWorkspace } from "@/components/workspace-provider";
import { completion } from "@/lib/brand-strategy";
import { useConnections } from "@/lib/use-connections";
import { useInboxUnreadState } from "@/lib/use-inbox-unread";
import { isBrowserDemo } from "@/lib/demo";
import { dashboardGreeting, emailDashboardItems, localDashboardItems } from "@/lib/dashboard-data";
import { buildTodos } from "@/lib/dashboard-todos";
import { DEFAULT_PERIOD, PERIOD_KEY, periodRange, type Period } from "@/lib/dashboard-metrics";
import { dashboardUrl, savedPeriod } from "@/lib/page-data";
import { useSource } from "@/components/dashboard/sources";
import { DashProvider, type DashContext, type InsightsData } from "@/components/dashboard/widgets";
import "../../dashboard-widgets.css";

/** The reporting period, remembered in this browser. */
function usePeriod() {
  const [period, setPeriod] = useState<Period | null>(null);
  useEffect(() => setPeriod(savedPeriod()), []);
  const update = (p: Period) => {
    setPeriod(p);
    try {
      localStorage.setItem(PERIOD_KEY, p);
    } catch {
      /* storage blocked */
    }
  };
  return [period, update] as const;
}

const SAVE_FAILED = "Opslaan is niet gelukt. Je wijzigingen staan er nog; probeer het opnieuw.";

export default function Dashboard() {
  const { data, ready } = useWorkspace();
  const { status, loaded, connections, error: connectionsError } = useConnections();
  const [layout, saveLayout] = useDashboardLayout();
  const mobile = useMobile();
  const [chosen, setPeriod] = usePeriod();
  const period = chosen ?? DEFAULT_PERIOD;
  const range = useMemo(() => periodRange(period), [period]);
  const inbox = useInboxUnreadState();
  // In demo mode the hook never fetches.
  const unread = isBrowserDemo() ? null : inbox.count;
  // One shared, measured read for the key figures, Google search, reviews and e-mail.
  const insights = useSource<InsightsData>(chosen ? dashboardUrl(chosen) : null);

  // Customising works on a draft; only "Opslaan" makes it the real layout.
  const [draft, setDraft] = useState<DashboardLayout | null>(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");
  const [said, setSaid] = useState("");
  const [adding, setAdding] = useState(false);
  const shown = draft ?? layout;
  const dirty = !!draft && JSON.stringify(draft) !== JSON.stringify(layout);
  useUnsaved(dirty);
  const frame = useRef<HTMLDivElement>(null);
  const focus = (css: string) => window.requestAnimationFrame(() => {
    const e = document.querySelector<HTMLElement>(css);
    e?.focus({ preventScroll: true });
    e?.scrollIntoView({ block: "nearest" });
  });
  function start() {
    setDraft(layout);
    setProblem("");
    setSaid("Je past nu het dashboard aan.");
    setAdding(false);
    focus(".dash-edit-bar button");
  }
  function stop(text: string) {
    setDraft(null);
    setProblem("");
    setSaid(text);
    focus(".dash-start");
  }
  async function save() {
    if (!draft) return;
    setSaving(true);
    setProblem("");
    const ok = await saveLayout(draft);
    setSaving(false);
    if (ok) stop("Je indeling is opgeslagen.");
    else setProblem(SAVE_FAILED);
  }
  function change(next: DashboardLayout, text: string) {
    setDraft(next);
    setSaid(text);
    // The tool that was used can be gone (hidden block): keep the keyboard near.
    window.requestAnimationFrame(() => {
      if (document.activeElement === document.body) document.querySelector<HTMLElement>(".dash-edit-bar button")?.focus({ preventScroll: true });
    });
  }

  const shownKey = visibleBlocks(shown).join();
  const visible = useMemo(() => new Set<string>(shownKey.split(",")), [shownKey]);

  if (!ready)
    return (
      <PageLayout title="Dashboard" className="dash dv">
        <div aria-busy="true" className="dash-sections">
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
  const thisWeek = upcoming.filter((i) => new Date(i.date).getTime() <= week);
  const failed = items.filter((i) => i.status === "blocked" || i.status === "failed");
  const review = items.filter((i) => i.status === "review");
  const todos = buildTodos({
    brandScore: completion(data.profile).percent,
    review: { count: review.length, href: review[0]?.href || "/studio/maken" },
    failed: { count: failed.length, href: failed[0]?.href || "/calendar", name: failed[0]?.title },
    campaigns: campaigns.length,
    plannedThisWeek: thisWeek.length,
    status: loaded ? status : undefined,
    issue: (provider) => connections.find((c) => c.provider === provider)?.issue,
  });
  const ctx: DashContext = {
    period,
    range,
    data,
    insights,
    status: (p) => (isBrowserDemo() ? "disconnected" : loaded ? status(p) : "unknown"),
    unread,
    unreadState: isBrowserDemo() ? "demo" : unread !== null ? "ok" : inbox.failed ? "error" : "loading",
    unreachable: !loaded && !!connectionsError,
    todos,
    planned: thisWeek.map((i) => ({ id: i.id, title: i.title, at: i.date, source: i.channel, href: i.href })),
    visible,
  };
  const more = shown.hidden.filter(blockOffered).length + KPI_CARDS.filter((k) => kpiOffered(k.id) && !shownKpis(shown).includes(k.id)).length;

  const closeAdd = () => { setAdding(false); focus(".dash-add-button"); };
  const panel = draft && (
    <AddPanel
      layout={draft}
      onClose={closeAdd}
      onAdd={(next, id, label) => {
        change(next, label + " toegevoegd.");
        // Show where it came, and keep the keyboard in the list.
        window.requestAnimationFrame(() => {
          document.querySelector(`[data-widget="${id}"], [data-kpi="${id}"]`)?.scrollIntoView({ block: "center" });
          document.querySelector<HTMLElement>(".dash-add li button, .dash-add h2")?.focus({ preventScroll: true });
        });
      }}
    />
  );

  return (
    // The greeting follows the active workspace (its profile name), so it changes with a workspace switch.
    <PageLayout
      title={draft ? "Dashboard aanpassen" : dashboardGreeting(data.profile.name, data.account.firstName)}
      mobileTitle={draft ? "Aanpassen" : "Dashboard"}
      className={"dash dv" + (draft ? " is-editing" : "")}
      actions={
        draft ? (
          <div className="dash-edit-bar" role="group" aria-label="Aanpassen">
            <button type="button" className="button secondary" disabled={saving} onClick={() => stop("Aanpassen geannuleerd. Alles staat zoals het was.")}>Annuleren</button>
            <button type="button" className="button secondary" disabled={saving || isDefaultLayout(draft)} onClick={() => change(DEFAULT_LAYOUT, "De standaardindeling staat klaar. Kies Opslaan om hem te bewaren.")}>Standaardindeling</button>
            <button type="button" className="button secondary dash-add-button" aria-expanded={adding} onClick={() => { setAdding(!adding); if (!adding) focus("#dash-add-title"); }}>
              <Plus size={15} aria-hidden="true" /> Toevoegen{more ? ` (${more})` : ""}
            </button>
            <button type="button" className="button primary" disabled={saving} onClick={() => void save()}>{saving ? "Opslaan…" : "Opslaan"}</button>
          </div>
        ) : (
          <>
            <PeriodPicker value={period} onChange={setPeriod} />
            <button type="button" className="button secondary dash-start" onClick={start}>
              <SlidersHorizontal size={15} aria-hidden="true" />
              Aanpassen
            </button>
          </>
        )
      }
    >
      <p className="sr-only" role="status">{said}</p>
      {problem && <p className="dash-problem" role="alert">{problem}</p>}
      <div ref={frame} className={"dash-frame" + (draft && adding ? " is-adding" : "")}>
        <DashProvider value={ctx}>
          <Sections layout={shown} mobile={mobile} demo={isBrowserDemo()} edit={draft ? { onChange: change } : undefined} />
        </DashProvider>
        {draft && (!mobile ? panel : adding && <MenuLayer root={frame} onClose={closeAdd}>{panel}</MenuLayer>)}
      </div>
      {!draft && !visibleBlocks(layout).length && (
        <p className="dash-none">
          Je hebt alle blokken verborgen.{" "}
          <button type="button" className="text-link" onClick={start}>
            Dashboard aanpassen
          </button>
        </p>
      )}
    </PageLayout>
  );
}
