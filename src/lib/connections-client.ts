import { connectionCache } from "./connection-cache";

export const connectionChange = "mavix:connections-changed";
export const connectionsCache = connectionCache(async (scope) => {
  const response = await fetch("/api/integrations", { cache: "no-store", headers: { "X-Mavix-Scope": scope } });
  if (!response.ok) throw new Error("Koppelingen konden niet worden geladen.");
  const result = await response.json();
  if (result.scope !== scope || !Array.isArray(result.connections)) throw new Error("De werkruimte is gewijzigd.");
  return result.connections;
});

export function invalidateConnections(broadcast = true) {
  connectionsCache.clear();
  window.dispatchEvent(new Event(connectionChange));
  if (broadcast) {
    try { localStorage.setItem(connectionChange, crypto.randomUUID()); } catch { /* Per-tab invalidation still works. */ }
  }
}
