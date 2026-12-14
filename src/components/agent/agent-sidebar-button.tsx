"use client";
import { useAgent } from "./agent-provider";
import { MafixBlobIcon } from "./agent-fullscreen";

// "Vraag Mafix"-knop bovenaan de zijbalk: opent het fullscreen agent-scherm.
export function AgentSidebarButton({ onOpen }: { onOpen?: () => void }) {
  const { openPanel, panelOpen } = useAgent();
  return (
    <div className="mx-ask-wrap">
    <button
      type="button"
      className="mx-ask-button"
      aria-haspopup="dialog"
      aria-expanded={panelOpen}
      aria-keyshortcuts="Control+K Meta+K"
      title="Vraag Mafix (Ctrl+K)"
      onClick={() => {
        onOpen?.();
        openPanel();
      }}
    >
      <MafixBlobIcon />
      <span>Vraag Mafix</span>
    </button>
    </div>
  );
}
