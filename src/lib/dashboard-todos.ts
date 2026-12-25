// "Jouw to-do's": the dashboard's task center, built only from real workspace
// state. Urgent items (failures, broken connections) come first, then open
// onboarding steps, then what is already done.

export type Todo = {
  id: string;
  title: string;
  /** Longer title for a computer: names the item itself. */
  wide?: string;
  detail: string;
  href: string;
  cta?: string;
  done: boolean;
  urgent?: boolean;
  /** 0–100 for steps with measurable progress. */
  progress?: number;
};

export type TodoInput = {
  brandScore: number;
  review: { count: number; href: string };
  failed: { count: number; href: string; name?: string };
  campaigns: number;
  plannedThisWeek: number;
  /** Connection status per provider; undefined while still loading. */
  issue?: (provider: string) => import("./integration-status").IntegrationIssue | null | undefined;
  status?: (provider: string) => string;
};

const PROVIDERS: [string, string][] = [
  ["instagram", "Instagram"],
  ["google_business", "Google Bedrijfsprofiel"],
  ["gmail", "Gmail"],
  ["google_calendar", "Google Agenda"],
  ["google_search_console", "Google Search Console"],
];
const BROKEN = ["reconnect_required", "expired", "permission_missing", "error", "temporary", "quota"];

/** Where a connection is repaired: Google services share one account card. */
export function integrationHref(provider: string) {
  const card = provider === "gmail" || provider.startsWith("google_") ? "google" : provider;
  return "/account/integraties?beheer=" + card;
}

/** The real problem per backend status, in plain words. A temporary provider
 *  problem (error, temporary, quota) needs no action from the customer. */
function brokenTodo(state: string, provider: string, label: string): Todo {
  const temporary = ["error", "temporary", "quota"].includes(state);
  const permission = state === "permission_missing";
  return {
    id: "reconnect-" + provider,
    title: temporary ? `${label} tijdelijk niet beschikbaar` : permission ? `Toestemming voor ${label} controleren` : `${label} opnieuw koppelen`,
    detail: state === "quota"
      ? `De limiet van ${label} is bereikt. Mafix probeert het later vanzelf opnieuw; de koppeling blijft bewaard.`
      : temporary
        ? `${label} is tijdelijk niet bereikbaar. Probeer het later opnieuw; de koppeling blijft bewaard.`
        : permission
          ? `${label} is gekoppeld, maar Mafix mist een toestemming. Verbind opnieuw en vink alles aan.`
          : state === "expired"
            ? `De toegang tot ${label} is verlopen. Eén keer opnieuw verbinden en alles loopt weer.`
            : `${label} accepteert de opgeslagen toegang niet meer. Eén keer opnieuw verbinden en alles loopt weer.`,
    href: integrationHref(provider),
    cta: temporary ? "Status bekijken" : permission ? "Toestemming geven" : "Opnieuw verbinden",
    done: false,
    urgent: true,
  };
}

export function buildTodos(i: TodoInput): Todo[] {
  const urgent: Todo[] = [];
  if (i.failed.count)
    urgent.push({
      id: "failed",
      title: i.failed.count === 1 ? "Een gepland item heeft aandacht nodig" : `${i.failed.count} geplande items hebben aandacht nodig`,
      wide: i.failed.name && `Niet geplaatst: ${i.failed.name}${i.failed.count > 1 ? ` en nog ${i.failed.count - 1}` : ""}`,
      detail: "Bekijk wat er misging en plan opnieuw in.",
      href: i.failed.href,
      cta: "Bekijken",
      done: false,
      urgent: true,
    });
  if (i.status) {
    for (const [provider, label] of PROVIDERS) {
      const issue = i.issue?.(provider);
      const state = issue === "quota" || issue === "temporary" ? issue : i.status(provider);
      if (BROKEN.includes(state)) urgent.push(brokenTodo(state, provider, label));
    }
    if (i.status("google_business") === "selection_required")
      urgent.push({
        id: "gbp-location",
        title: "Kies je bedrijfslocatie",
        detail: "Nog één stap om je Google-reviews in Mafix te zien.",
        href: "/account/integraties?select=google_business",
        cta: "Locatie kiezen",
        done: false,
        urgent: true,
      });
  }

  const steps: Todo[] = [
    {
      id: "review",
      title: "Wacht op goedkeuring",
      detail: i.review.count
        ? i.review.count === 1
          ? "1 concept staat klaar voor jouw akkoord."
          : `${i.review.count} concepten staan klaar voor jouw akkoord.`
        : "Niets wacht op je akkoord. Nieuwe concepten verschijnen hier.",
      // One concept opens directly; several open the filtered list in Content Studio.
      href: i.review.count === 1 ? i.review.href : i.review.count > 1 ? "/studio?tab=alles&status=review" : "/studio/maken",
      cta: i.review.count > 1 ? "Alles beoordelen" : "Beoordelen",
      done: i.review.count === 0,
    },
    {
      id: "brand",
      title: "Brand Hub aanvullen",
      detail:
        i.brandScore >= 100
          ? "Je Brand Hub is compleet. Mafix schrijft in jouw stem."
          : "Hoe completer je Brand Hub, hoe beter Mafix in jouw stem schrijft.",
      href: "/brand-hub",
      cta: "Aanvullen",
      done: i.brandScore >= 100,
      progress: Math.max(0, Math.min(100, Math.round(i.brandScore))),
    },
    {
      id: "week",
      title: "Plan je content voor deze week",
      detail: i.plannedThisWeek
        ? `${i.plannedThisWeek} ${i.plannedThisWeek === 1 ? "item staat" : "items staan"} ingepland voor de komende 7 dagen.`
        : "Zet minstens één post of e-mail klaar voor de komende 7 dagen.",
      href: "/calendar",
      cta: "Kalender openen",
      done: i.plannedThisWeek > 0,
    },
    {
      id: "email",
      title: "Maak je eerste e-mailcampagne",
      detail: i.campaigns ? "Je eerste campagne staat in je werkruimte." : "Een nieuwsbrief staat in een paar minuten klaar.",
      href: "/email?tab=assist",
      cta: "Campagne maken",
      done: i.campaigns > 0,
    },
  ];
  if (i.status) {
    const instagram = i.status("instagram");
    const gbp = i.status("google_business");
    steps.push(
      {
        id: "instagram",
        title: "Koppel Instagram",
        detail: instagram === "connected" ? "Instagram-berichten komen binnen in je Inbox." : "Beantwoord Instagram-berichten direct vanuit je Inbox.",
        href: "/account/integraties",
        cta: "Koppelen",
        done: instagram !== "disconnected" && !BROKEN.includes(instagram),
      },
      {
        id: "gbp",
        title: "Koppel Google Bedrijfsprofiel",
        detail: gbp === "connected" ? "Je Google-reviews staan in Mafix." : "Lees en beantwoord je Google-reviews op één plek.",
        href: "/account/integraties",
        cta: "Koppelen",
        done: gbp !== "disconnected" && !BROKEN.includes(gbp),
      },
    );
  }
  return [...urgent, ...steps.filter((s) => !s.done), ...steps.filter((s) => s.done)];
}

/**
 * Progress over the regular steps. Urgent fixes are counted apart: they are
 * not "progress", but the user should see how many need attention.
 */
export function todoProgress(todos: Todo[]) {
  const steps = todos.filter((t) => !t.urgent);
  return { done: steps.filter((t) => t.done).length, total: steps.length, urgent: todos.filter((t) => t.urgent).length };
}

/** One line under the title: the step count and, apart, what needs attention. */
export function todoSummary(todos: Todo[]) {
  const { done, total, urgent } = todoProgress(todos);
  const open = total - done;
  const parts: string[] = [];
  if (urgent) parts.push(urgent === 1 ? "1 koppeling heeft aandacht nodig" : `${urgent} koppelingen of items hebben aandacht nodig`);
  parts.push(open === 0 ? "Alle stappen zijn afgerond" : `${done} van ${total} stappen afgerond`);
  return parts.join(" · ");
}
