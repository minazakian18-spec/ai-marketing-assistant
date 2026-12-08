import Link from "next/link";
import { publishedLabel, sentLabel } from "@/lib/status-labels";
import { LayoutDashboard, PenLine, Layers, ArrowUpRight, Plus, CalendarDays } from "lucide-react";
import { InstagramLogo as Instagram, GmailLogo as Mail } from "@/components/brand-logos";
import type { ReactNode } from "react";
import { modeName, type WorkspaceView } from "@/lib/workspace-navigation";
// In-page sections of a channel workspace. The ?tab= values (overview,
// assist, auto) are kept so existing links and bookmarks keep resolving.
export function WorkspaceNav({
  root,
  view,
  channel,
}: {
  root: string;
  view: WorkspaceView;
  channel: string;
}) {
  const tabs: [WorkspaceView, string][] = [
    ["overview", "Overzicht"],
    ["assist", "Maken"],
    ["auto", "Automatisering"],
  ];
  return (
    <nav className="ws-tabs" aria-label={channel + " onderdelen"}>
      {tabs.map(([key, label]) => (
        <Link
          key={key}
          href={root + "?tab=" + key}
          aria-current={view === key ? "page" : undefined}
          scroll={false}
        >
          {label}
          {key === "auto" && <span className="ws-tab-soon">Binnenkort</span>}
        </Link>
      ))}
    </nav>
  );
}
export function SettingsGroup({
  title,
  description,
  children,
  open = false,
}: {
  title: string;
  description: string;
  children: ReactNode;
  open?: boolean;
}) {
  return (
    <details className="panel channel-settings-group" open={open || undefined}>
      <summary>
        <span>
          <strong>{title}</strong>
          <small>{description}</small>
        </span>
        <span className="channel-chevron" aria-hidden="true">
          ⌄
        </span>
      </summary>
      <div>{children}</div>
    </details>
  );
}
export type ChannelItem = {
  id: string;
  title: string;
  kind: string;
  status: string;
  /** The provider confirmed publishing or sending (post.instagram, campaign.delivery). */
  confirmed?: boolean;
  date: string;
  createdAt: string;
  href: string;
};
const dateLabel = (d: string) =>
  d
    ? new Date(d).toLocaleString("nl-NL", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "Nog niet gepland";
const statusLabel: Record<string, string> = {
  draft: "Wacht op goedkeuring",
  blocked: "Geblokkeerd",
  failed: "Mislukt",
  approved: "Goedgekeurd",
  scheduled: "Ingepland",
  rejected: "Afgewezen",
};
const itemLabel = (i: ChannelItem) => (i.status === "published" ? publishedLabel(!!i.confirmed) : i.status === "sent" ? sentLabel(!!i.confirmed) : statusLabel[i.status]);
export function ChannelOverview({
  channel,
  root,
  mode,
  enabled,
  requireApproval,
  items,
  contacts,
}: {
  channel: "Instagram" | "Email";
  root: string;
  mode: string;
  enabled: boolean;
  requireApproval: boolean;
  items: ChannelItem[];
  contacts?: number;
}) {
  const now = new Date(),
    monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  monday.setHours(0, 0, 0, 0);
  const end = new Date(monday);
  end.setDate(end.getDate() + 7);
  const scheduled = items
    .filter((i) => i.status === "scheduled" && new Date(i.date) > now)
    .sort((a, b) => a.date.localeCompare(b.date));
  const weekly = items.filter(
    (i) =>
      i.status === "scheduled" &&
      new Date(i.date) >= monday &&
      new Date(i.date) < end,
  );
  const latest = [...items].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  )[0];
  const sent = [...items]
    .filter((i) => ["sent", "published"].includes(i.status))
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const email = channel === "Email";
  const Icon = email ? Mail : Instagram;
  const active = enabled && mode !== "assist";
  const autoPublishing = active && !requireApproval;
  return (
    <>
      <div className="channel-kpis">
        {[
          [
            "Wacht op goedkeuring",
            String(items.filter((i) => i.status === "draft").length),
            "Concepten die op jouw akkoord wachten",
          ],
          [
            email ? "Geplande campagnes" : "Gepland deze week",
            String(email ? scheduled.length : weekly.length),
            email ? "Toekomstige verzendingen" : "In je kalender",
          ],
          [
            email ? "Ingeschreven contacten" : "Bereik deze maand",
            email ? String(contacts || 0) : "—",
            email ? "Uit je contacten" : "Koppel Instagram om bereik te zien",
          ],
          [
            email ? "Klikratio" : "Interactie",
            "—",
            email
              ? "Beschikbaar zodra campagnes echt verstuurd worden"
              : "Koppel Instagram om interactie te zien",
          ],
        ].map(([label, value, note]) => (
          <article className="panel" key={label}>
            <small>{label}</small>
            <strong>{value}</strong>
            <span>{note}</span>
          </article>
        ))}
      </div>
      <div className="channel-recent">
        {[
          [
            email ? "Laatst verzonden campagne" : "Laatst gemaakte content",
            email ? sent : latest,
          ],
          [email ? "Komende campagne" : "Komende geplande post", scheduled[0]],
        ].map(([label, item]) => {
          const c = item as ChannelItem | undefined;
          return (
            <section className="panel" key={String(label)}>
              <h3>
                <CalendarDays size={16} />
                {String(label)}
              </h3>
              {c ? (
                <>
                  <Link href={c.href}>
                    {c.title}
                    <ArrowUpRight size={15} />
                  </Link>
                  <p>
                    {c.kind} · {itemLabel(c)} ·{" "}
                    {dateLabel(c.date || c.createdAt)}
                  </p>
                </>
              ) : (
                <>
                  <p>
                    {email && label === "Laatst verzonden campagne"
                      ? "Er zijn nog geen campagnes verzonden."
                      : "Hier verschijnt je content zodra die klaarstaat."}
                  </p>
                  <Link href={root + "?tab=assist"}>
                    Maak een {email ? "e-mail" : "concept"}{" "}
                    <ArrowUpRight size={15} />
                  </Link>
                </>
              )}
            </section>
          );
        })}
      </div>

    </>
  );
}
export function ContentLibrary({ items }: { items: ChannelItem[] }) {
  return (
    <SettingsGroup
      title="Alle content"
      description="Ook goedgekeurde en afgewezen concepten blijven beschikbaar."
    >
      <div className="channel-library">
        {items.length ? (
          [...items]
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
            .map((i) => (
              <Link key={i.id} href={i.href}>
                <span>
                  <strong>{i.title}</strong>
                  <small>
                    {i.kind} · {itemLabel(i)}
                  </small>
                </span>
                <ArrowUpRight size={16} />
              </Link>
            ))
        ) : (
          <p className="field-note">Je hebt nog geen content gemaakt.</p>
        )}
      </div>
    </SettingsGroup>
  );
}
