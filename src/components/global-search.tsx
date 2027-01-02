"use client";
import { GOOGLE_EXTRAS } from "@/lib/google-extras";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { navigationGroups } from "@/lib/navigation";
import { accountGroups } from "@/components/account/account-nav";

// Jump to any page or setting: type a few letters, pick with the arrow keys,
// Enter opens it. Real navigation only; it does not search content.
// "/" focuses the field outside a text field. (Ctrl/⌘ + K en Ctrl/⌘ + J
// openen "Vraag Mafix".)
type Entry = { href: string; label: string; group: string; hint?: string; keywords?: string };

const KEYWORDS: Record<string, string> = {
  "/dashboard": "overzicht start home vandaag",
  "/agent": "ai assistent chat vraag",
  "/inbox": "berichten gesprekken whatsapp gmail instagram facebook messenger dm",
  "/contacten": "klanten lijst adressen import",
  "/studio": "content maken posts teksten afbeeldingen concepten",
  "/media": "video studio reel commercial film cinema higgsfield ai video",
  "/social": "instagram facebook posts social",
  "/email": "nieuwsbrief mail campagnes mailing",
  "/calendar": "planning agenda kalender inplannen",
  "/reviews": "google beoordelingen sterren antwoorden",
  "/ads": "advertenties campagnes adwords zoekwoorden",
  "/seo": "zoekmachine website vindbaarheid zoekwoorden",
  "/inzichten": "analytics statistieken cijfers rapport resultaten",
  "/brand-hub": "merk bedrijf huisstijl toon doelgroep",
  "/library": "media afbeeldingen bestanden uploads foto's",
  "/account/integraties": "koppelingen verbinden google meta instagram gmail",
  "/account": "profiel naam inloggen uitloggen",
  "/account/bedrijf": "telefoonnummer adres vestiging btw kvk bedrijfsgegevens",
  "/account/facturatie": "factuur facturen rekening rekeningen betaling betalen betaalmethode kosten prijs prijzen opzeggen abonnement",
};

function entries(): Entry[] {
  const seen = new Set<string>();
  const list: Entry[] = [];
  const add = (e: Entry) => {
    if (seen.has(e.href)) return;
    seen.add(e.href);
    list.push(e);
  };
  for (const g of navigationGroups)
    for (const i of g.items) add({ href: i.href, label: i.label, group: g.label || "Algemeen", keywords: KEYWORDS[i.href] });
  add({ href: "/studio", label: "Content maken", group: "Acties", keywords: "post story maken schrijven nieuwe content" });
  add({ href: "/studio?tab=in-een", label: "Alles in één keer", group: "Acties", keywords: "campagne instagram facebook nieuwsbrief" });
  if (GOOGLE_EXTRAS) add({ href: "/ads?tab=ideas", label: "Nieuwe advertentie-ideeën", group: "Acties", keywords: "google ads voorstel" });
  add({ href: "/media?tab=video", label: "Nieuwe video maken", group: "Acties", keywords: "video reel ai film" });
  for (const g of accountGroups)
    for (const [href, label, hint] of g.links) add({ href, label, hint, group: "Instellingen", keywords: "instellingen account " + (KEYWORDS[href] || "") });
  return list;
}

const noSubscribe = () => () => {};
const isApple = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

const fold = (s: string) => s.toLocaleLowerCase("nl").normalize("NFD").replace(/[̀-ͯ]/g, "");

function searchIn(all: Entry[], query: string): Entry[] {
  const q = fold(query.trim());
  if (!q) return all;
  const words = q.split(/\s+/);
  return all
    .map((e) => {
      const label = fold(e.label);
      const hay = fold([e.label, e.hint, e.group, e.keywords].filter(Boolean).join(" "));
      if (!words.every((w) => hay.includes(w))) return null;
      return { e, score: label.startsWith(q) ? 0 : label.includes(q) ? 1 : 2 };
    })
    .filter((r): r is { e: Entry; score: number } => r !== null)
    .sort((a, b) => a.score - b.score)
    .map((r) => r.e);
}
/** The same search for "Meer" on a phone. */
export const searchPages = (query: string) => searchIn(entries(), query);

export function GlobalSearch() {
  const router = useRouter();
  const all = useMemo(() => entries(), []);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  const results = useMemo(() => {
    return searchIn(all, query);
  }, [all, query]);

  // "Ctrl K" on the server, "⌘ K" on Apple devices after hydration.
  const mac = useSyncExternalStore(noSubscribe, isApple, () => false);

  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      e.preventDefault();
      input.current?.focus();
    }
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, []);

  useEffect(() => {
    if (!open) return;
    function outside(e: PointerEvent) {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  function go(entry: Entry | undefined) {
    if (!entry) return;
    setOpen(false);
    setQuery("");
    input.current?.blur();
    router.push(entry.href);
  }

  const listId = id + "-list";
  const optionId = (i: number) => `${id}-opt-${i}`;
  return (
    <div className="gs" ref={box}>
      <span className="gs-icon" aria-hidden="true">
        <Search size={15} />
      </span>
      <input
        ref={input}
        type="search"
        className="gs-input"
        role="combobox"
        aria-label="Zoek een pagina of instelling"
        aria-keyshortcuts="/"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && results[active] ? optionId(active) : undefined}
        placeholder="Zoeken"
        autoComplete="off"
        spellCheck={false}
        value={query}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
            setActive((a) => Math.min(a + 1, results.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === "Enter") {
            e.preventDefault();
            go(results[active]);
          } else if (e.key === "Escape") {
            if (query) setQuery("");
            else {
              setOpen(false);
              input.current?.blur();
            }
          }
        }}
      />
      {!open && (
        <kbd className="gs-kbd" aria-hidden="true">
          /
        </kbd>
      )}
      {open && (
        <div className="gs-pop">
          <ul id={listId} role="listbox" aria-label="Pagina's en instellingen" className="gs-list">
            {results.map((r, i) => {
              const head = i === 0 || results[i - 1].group !== r.group ? r.group : "";
              return (
                <li key={r.href} role="presentation">
                  {head && (
                    <span className="gs-group" aria-hidden="true">
                      {head}
                    </span>
                  )}
                  <div
                    id={optionId(i)}
                    role="option"
                    aria-selected={i === active}
                    className={"gs-option" + (i === active ? " is-active" : "")}
                    onPointerMove={() => setActive(i)}
                    onPointerDown={(e) => e.preventDefault()}
                    onClick={() => go(r)}
                  >
                    <span>{r.label}</span>
                    {r.hint && <small>{r.hint}</small>}
                  </div>
                </li>
              );
            })}
          </ul>
          {results.length === 0 && <p className="gs-empty">Geen pagina gevonden voor “{query.trim()}”.</p>}
        </div>
      )}
    </div>
  );
}
