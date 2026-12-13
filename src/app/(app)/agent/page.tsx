"use client";
import { Suspense } from "react";
import { AgentWorkspace } from "@/components/agent/agent-workspace";
import { PageLayout } from "@/components/page-layout";
import "../../agent.css";

// Mafix Agent: persistent conversation workspace (see agent-workspace.tsx).
export default function AgentPage() {
  return (
    <PageLayout title="Mafix Agent" subtitle="Vraag in gewone taal wat je nodig hebt. Mafix zet het als concept voor je klaar." fill>
      <Suspense fallback={<p role="status">Mafix Agent laden…</p>}>
        <AgentWorkspace />
      </Suspense>
    </PageLayout>
  );
}
