"use client";
import { postCounts, postTitle } from "@/lib/instagram-publish";
import { Suspense, useState } from "react";
import Link from "next/link";
import {
  WorkspaceNav,
  ChannelOverview,
  SettingsGroup,
  ContentLibrary,
} from "@/components/channel/workspace-ui";
import { workspaceView, modeName } from "@/lib/workspace-navigation";
import { readPlanningContext, weekdayOf } from "@/lib/calendar/planning";

import { useRouter, useSearchParams } from "next/navigation";
import { Sparkles, PenLine, Orbit, CheckCheck, CalendarDays, Plug, Plus } from "lucide-react";
import { InstagramLogo as Instagram } from "@/components/brand-logos";
import { PageHeading } from "@/components/ui";
import { InboxView } from "@/components/inbox/inbox-view";
import { useWorkspace } from "@/components/workspace-provider";
import {
  defaultInstagram,
  settingsError,
  simulationSlots,
  samplePosts,
  type InstagramSettings,
} from "@/lib/instagram-model";
import { generateContent } from "@/lib/providers/mock";
import type { Post } from "@/lib/types";
import { InstagramOverview } from "./overview";
import { CreateStudio } from "./create";
import { PostWizard } from "@/components/post-wizard/wizard";
import "@/app/post-wizard.css";
import { AutopilotSettings } from "./autopilot";
import { ApprovalQueue, ScheduledContent } from "./queues";
import { publishStatusText, usePublishCapability } from "./publish";
function Workspace() {
  const { data, ready, save } = useWorkspace();
  const publishCap = usePublishCapability();
  const search = useSearchParams();
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const editPost = data.posts.find((p) => p.id === search.get("post"));
  // Maken: the step-by-step flow by default. The advanced editor (carousels,
  // AI images) for ?mode=geavanceerd, for posts made there, and for links that
  // open it with a brief, a type or a date (calendar, Agent).
  const advancedParams = ["mode", "start", "brief", "type", "date", "time", "source", "back", "view"].some((k) => k !== "mode" ? search.has(k) : search.get(k) === "geavanceerd");
  const wizardMode = !advancedParams && (!editPost || !!editPost.wizard);
  const settings = data.instagram || defaultInstagram;
  const tab = workspaceView(search.get("tab"), !!search.get("post"));
  // Date/time handed over from the calendar; all-day picks use the default
  // posting time for that weekday from the Instagram settings.
  const planning = readPlanningContext(
    new URLSearchParams(search.toString()),
    (d) => settings.times?.[weekdayOf(d)] || "18:00",
  );
  const items = data.posts.map((p) => ({
    id: p.id,
    title: postTitle(p),
    kind: p.contentType || "Post",
    status: p.status,
    confirmed: !!p.instagram,
    date: p.date,
    createdAt: p.createdAt,
    href: "/social?tab=assist&post=" + encodeURIComponent(p.id),
  }));
  function navigate(next: string, post?: Post) {
    router.replace(
      "/social?tab=" +
        next +
        (post ? "&post=" + encodeURIComponent(post.id) : ""),
      { scroll: false },
    );
    setMessage("");
  }
  async function persist(post: Post) {
    return await save({
      ...data,
      posts: data.posts.some((p) => p.id === post.id)
        ? data.posts.map((p) => (p.id === post.id ? post : p))
        : [post, ...data.posts],
    });
  }
  async function examples() {
    const added = samplePosts(new Date()).filter(
      (p) => !data.posts.some((existing) => existing.id === p.id),
    );
    if (await save({ ...data, posts: [...added, ...data.posts] }))
      setMessage(
        added.length
          ? added.length + " voorbeelditems toegevoegd."
          : "De voorbeeldset staat al in je werkruimte.",
      );
  }
  async function simulate(s: InstagramSettings) {
    const error = settingsError(s);
    if (error) {
      setMessage(error);
      return;
    }
    setBusy(true);
    try {
      const slots = simulationSlots(s, new Date());
      const topicToRule: Record<string, string> = {
        products: "products",
        reviews: "reviews",
        informative: "tips",
        behind: "branding",
        offers: "offers",
      };
      const topics = Object.keys(s.mix).filter(
        (k) => s.mix[k] > 0 && s.allowed[topicToRule[k]],
      );
      if (!topics.length) {
        setMessage("Sta minimaal één onderwerp uit je contentmix toe.");
        return;
      }
      const total = topics.reduce((n, k) => n + s.mix[k], 0);
      const posts: Post[] = [];
      let skipped = 0;
      for (let i = 0; i < slots.length; i++) {
        const slot = slots[i];
        const point = ((i + 0.5) / slots.length) * total;
        let sum = 0;
        const topic =
          topics.find((k) => {
            sum += s.mix[k];
            return point <= sum;
          }) || topics[0];
        const missing =
          !data.profile.name.trim() ||
          !data.profile.description.trim() ||
          (topic === "products" && !data.profile.products?.trim()) ||
          ["reviews", "offers"].includes(topic);
        if (missing && s.uncertain === "skip") {
          skipped++;
          continue;
        }
        const product =
          topic === "products"
            ? (data.profile.products || "").split("\n").filter(Boolean)[0] || ""
            : "";
        const topicTitle: Record<string, string> = {
          products: "Product in de spotlight",
          reviews: "Reviewconcept — voeg een echte review toe",
          informative: "Een tip vanuit ons bedrijf",
          behind: "Een kijkje achter de schermen",
          offers: "Aanbieding — bevestig eerst de actiegegevens",
        };
        const post = await generateContent({
          prompt: topicTitle[topic] || "Nieuw merkverhaal",
          type: slot.type,
          profile: data.profile,
          product,
          useWebsite: s.allowed.website && !!data.profile.website,
          photos: data.profile.media?.slice(0, 1) || [],
          duration: 5,
          videoMode: "Short AI Reel",
          variant: i % 3,
        });
        posts.push({
          ...post,
          source: "autopilot",
          date: slot.date,
          status: missing ? "draft" : slot.automatic ? "scheduled" : "draft",
          failureReason: missing
            ? "Controleer de ontbrekende broninformatie vóór goedkeuring."
            : undefined,
        });
      }
      if (await save({ ...data, instagram: s, posts: [...posts, ...data.posts] }))
        setMessage(
          posts.length +
            " concepten gemaakt: " +
            postCounts(posts).drafts +
            " in de goedkeuringswachtrij, " +
            postCounts(posts).upcoming +
            " in de planning." +
            (skipped
              ? " " + skipped + " overgeslagen bij ontbrekende informatie."
              : "") +
            (!slots.length
              ? " Er zijn geen toekomstige tijdsloten voor de gekozen dagen."
              : ""),
        );
    } catch {
      setMessage("Simulatie is niet gelukt. Probeer opnieuw.");
    } finally {
      setBusy(false);
    }
  }
  if (!ready) return <p role="status">Social laden…</p>;
  return (
    <div className="instagram-workspace">
      <PageHeading
        logos={["instagram", "facebook"]}
        title="Social"
        description="Maak, plan en automatiseer content voor je social kanalen."
        action={
          <div className="page-heading-actions">
            <Link className="button secondary" href="/account/integraties">
              <Plug size={15} />
              Integraties
            </Link>
            <Link className="button primary" href="/social?tab=assist">
              <Plus size={15} />
              Nieuwe post
            </Link>
          </div>
        }
      />

      <WorkspaceNav root="/social" channel="Social" view={tab} />
      <p role="status" className="ig-feedback ig-top-feedback">
        {message}
      </p>
      <div className="workspace-tab-enter" key={tab}>
        {tab === "inbox" ? (
          <InboxView fixed="instagram" />
        ) : tab === "overview" ? (
          <InstagramOverview posts={data.posts} settings={settings} />
        ) : tab === "assist" ? (
          <>
            <div className="channel-assist-intro">
              <p>
                AI doet alleen iets wanneer jij een opdracht geeft. Automatische
                instellingen vind je bij Auto Create.
              </p>
              {settings.mode !== "assist" && (
                <button
                  className="button secondary"
                  onClick={async () =>
                    await save({
                      ...data,
                      instagram: {
                        ...settings,
                        mode: "assist",
                        enabled: false,
                      },
                    })
                  }
                >
                  Assist activeren
                </button>
              )}
            </div>
            {wizardMode ? (
              <>
                <PostWizard key={editPost?.id || "new"} postId={editPost?.id} />
                <p className="pw-advanced">
                  Meer opties nodig, zoals carrousels of AI-beelden? <Link href="/social?tab=assist&mode=geavanceerd">Geavanceerd maken</Link>
                </p>
              </>
            ) : (
            <>
            <p className="pw-advanced pw-advanced-top">
              <Link href="/social?tab=assist">Stap voor stap maken</Link>
            </p>
            {search.get("post") && !editPost && (
              <p role="alert">
                Dit concept is niet gevonden. Je kunt hieronder nieuwe content
                maken.
              </p>
            )}
            <CreateStudio
              key={editPost?.id || "new"}
              editPost={editPost}
              initialDate={planning.dateTime || undefined}
              initialType={search.get("type") || undefined}
              fromCalendar={planning.fromCalendar}
              returnDate={planning.returnDate}
              focusPreview={search.get("view") === "preview"}
              initialBrief={search.get("brief")?.slice(0, 2000) || ""}
              start={search.get("start") === "ai" ? "ai" : search.get("start") === "manual" ? "manual" : undefined}
              profile={data.profile}
              onPersist={persist}
            />
            </>
            )}
            <SettingsGroup
              title="Wacht op goedkeuring"
              description="Je handmatige en automatische concepten."
            >
              <ApprovalQueue
                posts={data.posts}
                onEdit={(p) => navigate("assist", p)}
                onExamples={examples}
                onChange={persist}
              />
            </SettingsGroup>
          </>
        ) : (
          <>
            <AutopilotSettings
              key={settings.mode + settings.enabled}
              settings={settings}
              profile={data.profile}
              onSave={async (s) => await save({ ...data, instagram: s })}
              onRun={simulate}
              busy={busy}
            />
            {settings.requireApproval ? (
              <div className="channel-queue-section">
                <ApprovalQueue
                  posts={data.posts}
                  onEdit={(p) => navigate("assist", p)}
                  onExamples={examples}
                  onChange={persist}
                />
                <ScheduledContent posts={data.posts} onEdit={(p) => navigate("assist", p)} onExamples={examples} />
              </div>
            ) : (
              <>
                <div className="channel-queue-section">
                  <ScheduledContent
                    posts={data.posts}
                    onEdit={(p) => navigate("assist", p)}
                    onExamples={examples}
                  />
                </div>
                <SettingsGroup
                  title="Goedkeuring bij twijfel"
                  description="Concepten die jouw controle nodig hebben."
                >
                  <ApprovalQueue
                    posts={data.posts}
                    onEdit={(p) => navigate("assist", p)}
                    onExamples={examples}
                    onChange={persist}
                  />
                </SettingsGroup>
              </>
            )}
          </>
        )}
      </div>
      <div className="ig-workspace-footer">
        <Link href="/brand-hub">Brand Hub</Link>
        {!data.posts.length && (
          <button onClick={examples}>Voorbeeldcontent toevoegen</button>
        )}
      </div>
    </div>
  );
}
export function InstagramWorkspace() {
  return (
    <Suspense fallback={<p>Social laden…</p>}>
      <Workspace />
    </Suspense>
  );
}
