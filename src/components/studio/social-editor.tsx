"use client";
import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { NeedPhotos } from "@/components/need-photos";
import { PageLayout } from "@/components/page-layout";
import { useWorkspace } from "@/components/workspace-provider";
import { CreateStudio } from "@/components/instagram/create";
import { VideoConcept } from "@/components/studio/video-concept";
import { PostWizard } from "@/components/post-wizard/wizard";
import { defaultInstagram } from "@/lib/instagram-model";
import { readPlanningContext, weekdayOf } from "@/lib/calendar/planning";
import type { Post } from "@/lib/types";
import type { ContentType } from "@/lib/instagram-model";
import "@/app/post-wizard.css";

// The social editor (Instagram and Facebook, post and story) in Content
// Studio. It used to live under Social media; Social now only shows results.
// Same records (workspace.posts) and the same two editors as before:
// - the step-by-step wizard by default;
// - the advanced editor (carousels, AI images) for ?mode=geavanceerd, for
//   posts made there, and for links that hand over a brief, a type or a date
//   (Snel maken, the calendar, Mafix Agent).

const ADVANCED = ["start", "brief", "type", "date", "time", "source", "back", "view", "platform"];

function Editor() {
  const { data, save } = useWorkspace();
  const search = useSearchParams();
  const editPost = data.posts.find((p) => p.id === search.get("post"));
  const advanced = search.get("mode") === "geavanceerd" || ADVANCED.some((k) => search.has(k));
  const wizard = !advanced && (!editPost || !!editPost.wizard);
  const settings = data.instagram || defaultInstagram;
  const planning = readPlanningContext(new URLSearchParams(search.toString()), (d) => settings.times?.[weekdayOf(d)] || "18:00");
  const facebook = search.get("platform") === "facebook";
  // The type can change in the editor; the title follows.
  const [chosen, setChosen] = useState<ContentType>();
  const story = (editPost?.contentType || (advanced && chosen) || search.get("type")) === "Story";
  const video = editPost?.videoMode === "Video Studio";
  const title = video ? "Video" : editPost ? "Bewerken" : (facebook ? "Facebook-" : "Instagram-") + (story ? "story" : "post");

  async function persist(post: Post) {
    return await save({
      ...data,
      posts: data.posts.some((p) => p.id === post.id) ? data.posts.map((p) => (p.id === post.id ? post : p)) : [post, ...data.posts],
    });
  }

  return (
    <PageLayout title={title} back={{ href: "/studio", label: "Content Studio" }} className="instagram-workspace st2-make">
      <NeedPhotos>
      {video && editPost ? (
        <VideoConcept key={editPost.id} post={editPost} />
      ) : wizard ? (
        <>
          <PostWizard key={editPost?.id || "new"} postId={editPost?.id} />
          <p className="pw-advanced">
            Meer opties nodig, zoals carrousels of AI-beelden? <Link href="/studio/maken?mode=geavanceerd">Geavanceerd maken</Link>
          </p>
        </>
      ) : (
        <>
          <p className="pw-advanced pw-advanced-top">
            <Link href="/studio/maken">Stap voor stap maken</Link>
          </p>
          {search.get("post") && !editPost && <p role="alert">Dit concept is niet gevonden. Je kunt hieronder nieuwe content maken.</p>}
          <CreateStudio
            key={editPost?.id || "new"}
            editPost={editPost}
            initialDate={planning.dateTime || undefined}
            initialType={search.get("type") || undefined}
            onType={setChosen}
            platform={facebook ? "facebook" : undefined}
            fromCalendar={planning.fromCalendar}
            returnDate={planning.returnDate}
            focusPreview={search.get("view") === "preview"}
            initialBrief={search.get("brief")?.slice(0, 2000) || ""}
            start={search.get("start") === "ai" ? "ai" : search.get("start") === "manual" ? "manual" : undefined}
            profile={data.profile}
            // Started as a Facebook post or story: publish to the Facebook page unless the user picks otherwise.
            onPersist={(p) => persist(facebook && !p.platforms?.length ? { ...p, platforms: ["facebook"] } : p)}
          />
        </>
      )}
      </NeedPhotos>
    </PageLayout>
  );
}

export function SocialEditor() {
  return (
    <Suspense fallback={<p role="status">Laden…</p>}>
      <Editor />
    </Suspense>
  );
}
