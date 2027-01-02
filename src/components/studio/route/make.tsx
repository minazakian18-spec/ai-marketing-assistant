"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Clapperboard, FileText, GalleryHorizontalEnd, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/account/confirm-dialog";
import { useWorkspace } from "@/components/workspace-provider";
import { ROUTE_STEPS, sortParts } from "@/lib/content-route";
import { openRoutes, removeRoute } from "@/lib/content-route-store";
import { presetParts } from "@/lib/quick-create";
import type { Campaign } from "@/lib/campaigns";
import type { Workspace } from "@/lib/types";
import { PARTS } from "./parts";
import { ContentRoute, type RouteStart } from "./route";
import "@/app/post-wizard.css";
import "@/app/content-route.css";

// The Maken tab: the route, below it what was not finished yet and the few
// things that are made somewhere else. Links can start the route with parts
// and a subject (?tab=in-een, ?kanaal=, ?brief=) or open a draft (?maak=).

export function MakeTab() {
  const { data, save } = useWorkspace();
  const q = useSearchParams();
  const maak = q.get("maak") || "";
  const wants = JSON.stringify([maak, q.get("tab") === "maken" ? "" : q.get("tab") || "", q.get("kanaal") || "", q.get("brief") || q.get("doel") || ""]);
  const read = useCallback((w: string): RouteStart => {
    const [id, tab, kanaal, brief] = JSON.parse(w) as string[];
    return id ? { id } : { parts: presetParts(tab, kanaal), what: brief.slice(0, 700) };
  }, []);
  const [session, setSession] = useState(() => ({ key: 0, wants, start: read(wants) }));
  /** The draft this session works on: its own address must not start it again. */
  const own = useRef(maak);
  const [active, setActive] = useState(!!maak);
  const [remove, setRemove] = useState<Campaign | null>(null);

  const open = useCallback((start: RouteStart, w: string) => {
    own.current = start.id || "";
    setActive(!!start.id);
    setSession((s) => ({ key: s.key + 1, wants: w, start }));
  }, []);
  // A new link while this tab is open (search, a notification).
  useEffect(() => {
    if (wants === session.wants || (maak && maak === own.current) || wants === '["","","",""]') return;
    open(read(wants), wants);
  }, [wants, maak, session.wants, open, read]);

  const onId = useCallback((id: string) => {
    own.current = id;
    setActive(true);
  }, []);
  const drafts = openRoutes(data).filter((c) => c.id !== own.current);

  return (
    <>
      <ContentRoute key={session.key} start={session.start} onId={onId} onRestart={() => open({}, '["","","",""]')} />
      {!active && drafts.length > 0 && (
        <section className="mr-open" aria-labelledby="mr-open-title">
          <h2 id="mr-open-title">Verder waar je was</h2>
          <ul>
            {drafts.slice(0, 4).map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  className="mr-open-item"
                  onClick={() => {
                    open({ id: c.id }, JSON.stringify([c.id, "", "", ""]));
                    window.scrollTo({ top: 0 });
                  }}
                >
                  <span className="mr-open-pic">
                    {c.route!.photo ? (
                      // eslint-disable-next-line @next/next/no-img-element -- thumbnail
                      <img src={c.route!.photo} alt="" />
                    ) : (
                      sortParts(c.route!.parts)
                        .slice(0, 1)
                        .map((p) => {
                          const Icon = PARTS[p].icon;
                          return <Icon key={p} size={20} aria-hidden="true" />;
                        })
                    )}
                  </span>
                  <span className="mr-open-text">
                    <strong>{c.title}</strong>
                    <small>{ROUTE_STEPS[c.route!.step - 1]}</small>
                    <span>
                      {sortParts(c.route!.parts).map((p) => {
                        const Icon = PARTS[p].icon;
                        return <Icon key={p} size={14} aria-label={PARTS[p].label} />;
                      })}
                    </span>
                  </span>
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
                <button type="button" className="ui-icon-button" aria-label={"Verwijder " + c.title} onClick={() => setRemove(c)}>
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!active && (
        <nav className="mr-other" aria-label="Iets anders maken">
          <span>Iets anders maken</span>
          <Link href="/studio/maken?type=Carousel">
            <GalleryHorizontalEnd size={15} aria-hidden="true" /> Carrousel
          </Link>
          <Link href="/media">
            <Clapperboard size={15} aria-hidden="true" /> Video
          </Link>
          <Link href="/studio/tekst">
            <FileText size={15} aria-hidden="true" /> Flyer of advertentie
          </Link>
        </nav>
      )}
      <ConfirmDialog
        open={!!remove}
        onClose={() => setRemove(null)}
        title="Concept verwijderen?"
        confirmLabel="Verwijderen"
        danger
        onConfirm={async () => {
          const c = remove;
          setRemove(null);
          if (c) await save(removeRoute(data as Workspace, c.id), "Concept verwijderd");
        }}
      >
        De teksten van dit concept verdwijnen. Foto&apos;s in je Bibliotheek en wat al is ingepland of geplaatst blijven staan.
      </ConfirmDialog>
    </>
  );
}
