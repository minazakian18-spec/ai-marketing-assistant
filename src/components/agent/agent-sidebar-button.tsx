"use client";
import Link from "next/link";
import { useMenuLink, useMenuPath } from "@/components/menu-speed";
import { MafixBlobIcon } from "./agent-fullscreen";

// "Vraag Mafix"-knop bovenaan de zijbalk: opent de pagina Vraag Mafix (/agent).
export function AgentSidebarButton({ onOpen }: { onOpen?: () => void }) {
  const active = useMenuPath() === "/agent";
  const quick = useMenuLink("/agent");
  return (
    <div className="mx-ask-wrap">
      <Link
        {...quick}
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
