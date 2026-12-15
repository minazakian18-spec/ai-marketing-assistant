"use client";
import { AgentFullscreen } from "@/components/agent/agent-fullscreen";

// Vraag Mafix als eigen pagina (geen pop-up). Zelfde chat en backend (/api/agent).
export default function AgentPage() {
  return <AgentFullscreen mode="page" />;
}
