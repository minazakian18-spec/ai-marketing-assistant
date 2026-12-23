"use client";
import { Suspense, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Plug } from "lucide-react";
import { HeaderLink } from "@/components/mobile/top-actions";
import { PageLayout } from "@/components/page-layout";
import { useWorkspace } from "@/components/workspace-provider";
import { socialRedirect } from "@/lib/workspace-navigation";
import { InstagramOverview } from "./overview";
import { SocialInsightsDashboard } from "@/components/social/insights-dashboard";

// Social media: the results of the social channels. Making content happens in
// Content Studio (/studio/maken); old Social links that opened the editor,
// the approval list or the inbox are sent to their new place.
const SUBTITLE = "Resultaten van je social kanalen.";

function Workspace() {
  const { data, ready } = useWorkspace();
  const search = useSearchParams();
  const router = useRouter();
  const target = socialRedirect(new URLSearchParams(search.toString()));
  useEffect(() => {
    if (target) router.replace(target);
  }, [target, router]);
  if (!ready || target)
    return (
      <PageLayout title="Social media" subtitle={SUBTITLE}>
        <p role="status">{target ? "Doorsturen…" : "Social laden…"}</p>
      </PageLayout>
    );
  return (
    <PageLayout
      title="Social media"
      subtitle={SUBTITLE}
      className="instagram-workspace"
      actions={
        <HeaderLink href="/account/integraties" label="Integraties" icon={<Plug size={15} />} />
      }
    >
      <SocialInsightsDashboard />
      <InstagramOverview posts={data.posts} />
    </PageLayout>
  );
}
export function InstagramWorkspace() {
  return (
    <Suspense fallback={<p>Social laden…</p>}>
      <Workspace />
    </Suspense>
  );
}
