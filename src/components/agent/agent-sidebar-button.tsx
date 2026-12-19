"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MafixBlobIcon } from "./agent-fullscreen";

// "Vraag Mafix"-knop bovenaan de zijbalk: opent de pagina Vraag Mafix (/agent).
export function AgentSidebarButton({ onOpen }: { onOpen?: () => void }) {
  const active = usePathname() === "/agent";
  return (
    <div className="mx-ask-wrap">
      <Link
        href="/agent"
        className={"mx-ask-button" + (active ? " is-active" : "")}
        aria-current={active ? "page" : undefined}
        aria-keyshortcuts="Control+K Meta+K"
        title="Vraag Mafix (Ctrl+K)"
        onClick={() => onOpen?.()}
      >
        <MafixBlobIcon />
        <span>Vraag Mafix</span>
      </Link>
    </div>
  );
}
