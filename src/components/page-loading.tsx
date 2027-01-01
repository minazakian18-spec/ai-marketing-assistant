"use client";
import { usePathname } from "next/navigation";
import { useWorkspace } from "@/components/workspace-provider";
import { PageLayout } from "@/components/page-layout";
import { dashboardGreeting } from "@/lib/dashboard-data";
import { navigationPath } from "@/lib/navigation";
import { pageHead, type PageShape } from "@/lib/page-heads";

// What you see right after a click, until the page itself is there: the real
// title and grey shapes in the layout of that page. Menu and top bar stay.
// data-laadscherm marks it for the speed tests (tests/snelheid).

const many = (n: number) => Array.from({ length: n }, (_, i) => i);
const Bar = ({ w, h }: { w?: string; h?: number }) => <span className="ui-skeleton pl-bar" style={{ width: w, height: h }} />;

function Shape({ shape }: { shape: PageShape }) {
  switch (shape) {
    case "dashboard":
      return (
        <>
          <div className="ui-skeleton pl-kpis" />
          <div className="pl-cols">{many(6).map((i) => <div key={i} className="ui-skeleton pl-block" />)}</div>
        </>
      );
    case "gesprekken":
      return (
        <div className="pl-split">
          <div className="pl-list"><h1>Inbox</h1><div className="ui-skeleton pl-search" />{many(9).map((i) => <div key={i} className="pl-row"><span className="pl-row-text"><Bar w="46%" /><Bar w="78%" /></span></div>)}</div>
          <div className="pl-side" />
        </div>
      );
    case "tabel":
      return (
        <>
          <Tools />
          <div className="pl-list is-card">{many(10).map((i) => <Row key={i} />)}</div>
        </>
      );
    case "lijst":
      return (
        <>
          <Tools />
          {many(4).map((i) => <div key={i} className="ui-skeleton pl-line-card" />)}
        </>
      );
    case "kaarten":
      return (
        <>
          <Tools />
          <div className="pl-cards">{many(12).map((i) => <div key={i} className="ui-skeleton" />)}</div>
        </>
      );
    case "kalender":
      return (
        <>
          <Tools />
          <div className="ui-skeleton pl-calendar" />
        </>
      );
    case "agent":
      return <div className="pl-agent"><Bar w="min(320px, 60%)" h={26} /><div className="ui-skeleton pl-input" /></div>;
    case "instellingen":
      return (
        <div className="pl-settings">
          <div className="pl-settings-nav">{many(7).map((i) => <Bar key={i} h={40} />)}</div>
          <div className="pl-stack"><Block /><Block /></div>
        </div>
      );
    default:
      return (
        <>
          <div className="pl-cols is-four">{many(4).map((i) => <div key={i} className="ui-skeleton pl-tile" />)}</div>
          <Block /><Block />
        </>
      );
  }
}
const Row = () => <div className="pl-row"><span className="ui-skeleton pl-dot" /><span className="pl-row-text"><Bar w="42%" /><Bar w="74%" /></span></div>;
const Tools = () => <div className="pl-tools"><Bar w="min(280px, 60%)" h={40} /><Bar w="112px" h={40} /></div>;
const Block = () => <div className="ui-skeleton pl-block" />;

export function PageLoading({ path: chosen }: { path?: string }) {
  const here = navigationPath(usePathname());
  const path = chosen ?? here;
  const { data, ready } = useWorkspace();
  const page = pageHead(path);
  if (!page) return <div data-laadscherm aria-busy="true" className="pl is-agent"><p className="sr-only" role="status">Pagina laden…</p><Shape shape={path === "/agent" ? "agent" : "blokken"} /></div>;
  const home = page.href === "/dashboard";
  return (
    <PageLayout
      title={home && ready ? dashboardGreeting(data.profile.name, data.account.firstName) : page.title}
      mobileTitle={page.title}
      subtitle={home ? "Je resultaten" : page.subtitle}
      actions={page.action ? <span className="ui-skeleton pl-action" aria-hidden="true" /> : undefined}
      edge={page.shape === "gesprekken"}
      fill={page.shape === "gesprekken" || page.shape === "kalender"}
    >
      <div data-laadscherm aria-busy="true" className={"pl is-" + page.shape}>
        <p className="sr-only" role="status">{page.title} laden…</p>
        {page.tabs && <div className="pl-tabs">{many(4).map((i) => <Bar key={i} w="92px" h={16} />)}</div>}
        <Shape shape={page.shape} />
      </div>
    </PageLayout>
  );
}

/** Inside a page that already shows its own header (settings). */
export function BlockLoading() {
  return <div data-laadscherm aria-busy="true" className="pl"><p className="sr-only" role="status">Laden…</p><Bar w="220px" h={22} /><Block /><Block /></div>;
}
