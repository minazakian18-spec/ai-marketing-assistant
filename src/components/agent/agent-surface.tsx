"use client";
import { AgentComposer } from "@/components/agent-composer";
import { Mavi } from "@/components/mavi";
import { useAgent } from "./agent-provider";

// Examples that write themselves into the empty input (Tab takes one over).
const SUGGESTIONS = [
  "Plan content voor volgende week",
  "Maak een Instagram-post voor dit weekend",
  "Schrijf een nieuwsbrief voor mijn klanten",
  "Help me reviews beantwoorden",
  "Wat is mijn volgende marketingstap?",
];

// The dashboard's Agent: one input, the primary entry point. Asking here
// opens the persistent Mavix Agent workspace with this prompt as the first
// message.
export function AgentSurface() {
  const { ask, busy } = useAgent();
  return (
    <section className="agent-surface" aria-labelledby="agent-surface-title">
      <h2 id="agent-surface-title" className="agent-surface-label">
        <Mavi size={14} /> Mavix Agent
      </h2>
      <AgentComposer
        size="large"
        busy={busy}
        attachments={false}
        onSubmit={(text) => ask(text)}
        placeholder="Vraag Mavix iets of geef een opdracht"
        suggestions={SUGGESTIONS}
      />
    </section>
  );
}
