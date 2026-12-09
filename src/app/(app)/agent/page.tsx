"use client";
import { Suspense } from "react";
import { AgentWorkspace } from "@/components/agent/agent-workspace";
import { PageLayout } from "@/components/page-layout";
import "../../agent.css";

// Mavix Agent: persistent conversation workspace (see agent-workspace.tsx).
export default function AgentPage() {
  return (
    <PageLayout title="Mavix Agent" subtitle="Vraag in gewone taal wat je nodig hebt. Mavix zet het als concept voor je klaar." fill>
      <Suspense fallback={<p role="status">Mavix Agent laden…</p>}>
        <AgentWorkspace />
      </Suspense>
    </PageLayout>
  );
}
