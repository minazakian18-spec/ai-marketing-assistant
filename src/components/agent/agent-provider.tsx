"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { MaviState } from "@/components/mavi";

// One Vraag Mafix chat shared across the signed-in app.

type AgentContext = {
  state: MaviState;
  busy: boolean;
  /** Ask from anywhere: opens the shared assistant and sends the prompt. */
  ask: (text: string) => void;
  /** For the /agent workspace: take the prompt handed over, if any. */
  takeHandoff: () => string | null;
  /** The /agent workspace reports real request activity (Mavi animation). */
  setActivity: (state: MaviState) => void;
  panelOpen: boolean;
  openPanel: () => void;
  closePanel: () => void;
};

const Context = createContext<AgentContext | null>(null);

export function AgentProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [state, setState] = useState<MaviState>("idle");
  const [panelOpen, setPanelOpen] = useState(false);
  const pending = useRef<string | null>(null);

  const ask = useCallback(
    (text: string) => {
      const q = text.trim();
      if (!q) return;
      pending.current = q;
      router.push("/agent");
    },
    [router],
  );

  const takeHandoff = useCallback(() => {
    const q = pending.current;
    pending.current = null;
    return q;
  }, []);

  // Keyboard shortcut: Ctrl/⌘ + J toggles the assistant.
  // Ctrl/⌘ + K is the page search in the top bar.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if ((e.metaKey || e.ctrlKey) && (k === "j" || k === "k") && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        if (pathname !== "/agent") router.push("/agent");
        else document.querySelector<HTMLTextAreaElement>(".mx-agent-input textarea")?.focus();
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [pathname, router]);

  const value = useMemo(
    () => ({
      state,
      busy: state === "thinking",
      ask,
      takeHandoff,
      setActivity: setState,
      panelOpen,
      openPanel: () => router.push("/agent"),
      closePanel: () => setPanelOpen(false),
    }),
    [state, ask, takeHandoff, panelOpen, router],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useAgent() {
  const ctx = useContext(Context);
  if (!ctx) throw new Error("useAgent must be used inside AgentProvider");
  return ctx;
}
