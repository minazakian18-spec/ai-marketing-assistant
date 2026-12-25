"use client";
import { useEffect, useState } from "react";
import { isBrowserDemo } from "@/lib/demo";
import { useWorkspace } from "@/components/workspace-provider";
import type { Connection } from "./connection-cache";
import { connectionChange, connectionsCache, invalidateConnections } from "./connections-client";

export type { Connection } from "./connection-cache";

export function useConnections() {
  const { draftScope, ready } = useWorkspace();
  const [view, setView] = useState<{ scope: string; list?: Connection[]; error?: string } | undefined>(() => {
    const list = draftScope ? connectionsCache.known(draftScope) : undefined;
    return list && { scope: draftScope, list };
  });
  useEffect(() => {
    if (!ready || !draftScope) return;
    if (isBrowserDemo()) {
      setView({ scope: draftScope, list: [] });
      return;
    }
    let active = true;
    let request = 0;
    const refresh = (reset = false) => {
      const id = ++request;
      if (reset) setView(undefined);
      void connectionsCache.load(draftScope).then(
        (list) => { if (active && request === id) setView({ scope: draftScope, list }); },
        (error: Error) => { if (active && request === id) setView((v) => ({ scope: draftScope, list: v?.scope === draftScope ? v.list : undefined, error: error.message })); },
      );
    };
    const invalidate = () => refresh(true);
    const focus = () => refresh();
    const restored = (event: PageTransitionEvent) => { if (event.persisted) invalidateConnections(false); };
    const storage = (event: StorageEvent) => { if (event.key === connectionChange) invalidateConnections(false); };
    refresh();
    window.addEventListener(connectionChange, invalidate);
    window.addEventListener("storage", storage);
    window.addEventListener("focus", focus);
    window.addEventListener("pageshow", restored);
    return () => {
      active = false;
      window.removeEventListener(connectionChange, invalidate);
      window.removeEventListener("storage", storage);
      window.removeEventListener("focus", focus);
      window.removeEventListener("pageshow", restored);
    };
  }, [draftScope, ready]);
  const current = view?.scope === draftScope ? view : undefined;
  const connections = current?.list ?? [];
  const loaded = current?.list !== undefined;
  const status = (provider: string) =>
    connections.find((c) => c.provider === provider)?.status ?? (loaded ? "disconnected" : "unknown");
  return { connections, loaded, status, error: current?.error };
}
