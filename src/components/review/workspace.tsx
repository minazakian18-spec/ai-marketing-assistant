"use client";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { HeaderLink } from "@/components/mobile/top-actions";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { LayoutDashboard, Inbox, Sparkles, Settings, Plug } from "lucide-react";
import { PageLayout } from "@/components/page-layout";
import { useWorkspace } from "@/components/workspace-provider";
import {
  ratingRules,
  regenerateResponse,
  reviewSettingsError,
  type RatingKey,
  type Review,
} from "@/lib/review-model";
import { sensitiveText } from "@/lib/automation";
import type { GoogleReview } from "@/lib/reviews/google";
import { ReviewApiProvider, type ReviewApi } from "./review-api";
import { ReviewOverview } from "./overview";
import { ReviewAutoReply } from "./auto-reply";
import { ReviewSettings } from "./settings";
import { LiveReviews } from "./live";
import { ReplyPreferences } from "./reply-preferences";
import { ReviewAutoReplyLive } from "./auto-reply-live";
import { isBrowserDemo } from "@/lib/demo";

type ReviewTab = "overview" | "inbox" | "auto-reply" | "settings";
const tabs: [ReviewTab, string, typeof LayoutDashboard][] = [
  ["overview", "Overzicht", LayoutDashboard],
  ["inbox", "Reviews", Inbox],
  ["auto-reply", "Automatisch", Sparkles],
  ["settings", "Instellingen", Settings],
];

const newReviewPool: Omit<Review, "id" | "initials" | "status" | "date">[] = [
  {
    reviewer: "Nina van Dijk",
    rating: 5,
    text: "Heldere communicatie en een resultaat waar we heel blij mee zijn.",
    aiResponse:
      "Dankjewel Nina! Wat fijn dat de communicatie en het resultaat goed zijn bevallen.",
  },
  {
    reviewer: "Bram Koster",
    rating: 4,
    text: "Prettige samenwerking, alleen de planning schoof een dag op.",
    aiResponse:
      "Bedankt voor je review, Bram! Fijn dat de samenwerking goed voelde — we kijken naar onze planning.",
  },
  {
    reviewer: "Elif Yildiz",
    rating: 2,
    text: "De service voldeed niet helemaal aan mijn verwachtingen op basis van de website.",
    aiResponse:
      "Vervelend om te horen, Elif. Neem gerust contact op zodat we kunnen kijken wat er beter kan.",
  },
];

function Workspace() {
  const search = useSearchParams();
  const { data, ready, save } = useWorkspace();
  const reviews = data.review.reviews;
  const settings = data.review.settings;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  // Real workspaces show real Google reviews only; sample reviews and the
  // Auto Reply simulation are test-mode only.
  const [demo, setDemo] = useState<boolean | null>(null);
  // Test mode uses the same review list as real accounts, with the sample
  // reviews and a local "API" (no Google). latest: the newest data, so
  // several quick saves (bulk approve) never overwrite each other.
  const latest = useRef(data);
  latest.current = data;
  const demoReviews = useMemo(() => reviews.map(toGoogleReview), [reviews]);
  const demoApi = useMemo<ReviewApi>(() => {
    const patchReview = async (id: string, patch: Partial<Review>) => {
      const d = latest.current;
      const next = { ...d, review: { ...d.review, reviews: d.review.reviews.map((r) => (r.id === id ? { ...r, ...patch } : r)) } };
      latest.current = next;
      await save(next);
    };
    const find = (id: string) => latest.current.review.reviews.find((r) => r.id === id);
    return {
      suggest: async (id) => {
        await new Promise((ok) => setTimeout(ok, 450));
        const r = find(id);
        if (!r) throw new Error("Deze review bestaat niet meer.");
        return regenerateResponse(r, latest.current.review.settings);
      },
      improve: async () => {
        throw new Error("In de testmodus verbetert Mafix je eigen tekst niet. Met een echt account wel.");
      },
      reply: async (id, comment, onlyIfUnanswered) => {
        const r = find(id);
        if (onlyIfUnanswered && r?.status === "published") return { skipped: true, reply: { comment: r.aiResponse, updateTime: r.date } };
        await patchReview(id, { aiResponse: comment, status: "published" });
        return { reply: { comment, updateTime: new Date().toISOString() } };
      },
      removeReply: async (id) => patchReview(id, { status: "new", aiResponse: "" }),
      skipDraft: async (id) => patchReview(id, { status: "new", aiResponse: "" }),
    };
  }, [save]);
  useEffect(() => setDemo(isBrowserDemo()), []);
  const raw = search.get("tab");
  const tab: ReviewTab = (
    ["overview", "inbox", "auto-reply", "settings"] as const
  ).includes(raw as ReviewTab)
    ? (raw as ReviewTab)
    : "overview";

  async function updateReview(id: string, patch: Partial<Review>) {
    await save({
      ...data,
      review: {
        settings,
        reviews: reviews.map((r) => (r.id === id ? { ...r, ...patch } : r)),
      },
    });
  }
  function approve(id: string) {
    updateReview(id, { status: "approved" });
  }
  function publish(id: string) {
    updateReview(id, { status: "published" });
  }
  function regenerate(id: string) {
    const target = reviews.find((r) => r.id === id);
    if (!target) return;
    updateReview(id, {
      aiResponse: regenerateResponse(target, settings),
      status: "drafted",
    });
  }
  function saveResponse(id: string, text: string) {
    updateReview(id, { aiResponse: text, status: "drafted" });
  }
  async function updateSettings(next: typeof settings) {
    const error = reviewSettingsError(next);
    if (error) {
      setMessage(error);
      return;
    }
    await save({ ...data, review: { settings: next, reviews } });
  }
  function simulate() {
    setBusy(true);
    setTimeout(async () => {
      const pick =
        newReviewPool[Math.floor(Math.random() * newReviewPool.length)];
      const id = "review-sim-" + Date.now();
      const initials = pick.reviewer
        .split(" ")
        .map((p) => p[0])
        .join("")
        .toUpperCase();
      // Same rules as real accounts: per rating on/off and direct or approval.
      const rule = ratingRules(settings)[String(pick.rating) as RatingKey];
      const autoHandled = settings.mode === "auto" && rule.enabled && rule.mode === "publish" && !sensitiveText(pick.text);
      const shell: Review = {
        ...pick,
        id,
        initials,
        date: new Date().toISOString(),
        aiResponse: "",
        status: autoHandled ? "published" : settings.mode === "assist" ? "new" : "drafted",
        autoHandled,
      };
      const newReview: Review = {
        ...shell,
        aiResponse: regenerateResponse(shell, settings),
      };
      await save({ ...data, review: { settings, reviews: [newReview, ...reviews] } });
      setBusy(false);
    }, 550);
  }

  if (!ready || demo === null)
    return (
      <PageLayout title="Reviews" subtitle="Lees en beantwoord je Google-reviews vanuit één plek.">
        <p role="status">Reviews laden…</p>
      </PageLayout>
    );
  const visibleTabs = tabs;
  const active: ReviewTab = tab;
  return (
    <PageLayout
      title="Reviews"
      subtitle="Lees en beantwoord je Google-reviews vanuit één plek."
      className="rv-workspace"
      actions={
        <HeaderLink href="/account/integraties" label="Integraties" icon={<Plug size={15} />} />
      }
    >
      {demo && (
        <p className="ws-notice">
          Testmodus: je ziet voorbeeldreviews. Met een echt account beheer je hier je echte Google-reviews.
        </p>
      )}
      <nav className="ws-tabs" aria-label="Reviews onderdelen">
        {visibleTabs.map(([key, label, Icon]) => (
          <Link
            key={key}
            href={"/reviews?tab=" + key}
            aria-current={active === key ? "page" : undefined}
          >
            <Icon size={16} />
            {label}
          </Link>
        ))}
      </nav>
      {message && (
        <p role="status" className="ig-feedback ig-top-feedback">
          {message}
        </p>
      )}
      <div className="workspace-tab-enter" key={active}>
        {!demo && (active === "overview" || active === "inbox") && <LiveReviews tab={active} />}
        {!demo && active === "settings" && <ReplyPreferences settings={settings} onChange={updateSettings} />}
        {!demo && active === "auto-reply" && <ReviewAutoReplyLive settings={settings} onChange={updateSettings} />}
        {demo && tab === "overview" && (
          <ReviewOverview reviews={reviews} mode={settings.mode} enabled={settings.enabled} />
        )}
        {demo && tab === "inbox" && (
          <ReviewApiProvider api={demoApi}>
            <LiveReviews tab="inbox" demo={{ reviews: demoReviews, location: data.profile.name || "Testbedrijf" }} />
          </ReviewApiProvider>
        )}
        {demo && tab === "auto-reply" && (
          <ReviewAutoReply
            settings={settings}
            onChange={updateSettings}
            onSimulate={simulate}
            busy={busy}
          />
        )}
        {demo && tab === "settings" && (
          <ReviewSettings settings={settings} onChange={updateSettings} />
        )}
      </div>
      <div className="ig-workspace-footer">
        <span>
          Antwoorden volgen de toon uit je <Link href="/brand-hub">Brand Hub</Link>.
        </span>
      </div>
    </PageLayout>
  );
}

export function ReviewWorkspace() {
  return (
    <Suspense fallback={<p>Reviews laden…</p>}>
      <Workspace />
    </Suspense>
  );
}

/** A sample review in the shape of a Google review (test mode). */
function toGoogleReview(r: Review): GoogleReview {
  const prepared = (r.status === "drafted" || r.status === "approved") && r.aiResponse.trim();
  return {
    id: r.id,
    provider: "google",
    location: "demo",
    reviewer: { name: r.reviewer, photoUrl: null, anonymous: false },
    rating: r.rating,
    comment: r.text,
    createTime: r.date,
    updateTime: r.date,
    reply: r.status === "published" ? { comment: r.aiResponse, updateTime: r.date } : null,
    draft: prepared ? { comment: r.aiResponse, createdAt: r.date } : null,
  };
}
