import { connectionCache } from "./connection-cache";

export const connectionChange = "mafix:connections-changed";
export const connectionsCache = connectionCache(async (scope) => {
  const response = await fetch("/api/integrations", { cache: "no-store", headers: { "X-Mafix-Scope": scope } });
  if (!response.ok) throw new Error("Koppelingen konden niet worden geladen.");
  const result = await response.json();
  if (result.scope !== scope || !Array.isArray(result.connections)) throw new Error("De werkruimte is gewijzigd.");
  return result.connections;
});

// Customer data kept for this tab (reviews) never outlives the account, the
// workspace or the connection it came from.
function clearTabData() {
  try {
    for (const key of Object.keys(sessionStorage)) if (key.startsWith("mafix.reviews.")) sessionStorage.removeItem(key);
  } catch { /* storage blocked: nothing was kept either */ }
}

// Called on sign-in, sign-out, workspace switch and connection changes, in every open tab.
export function invalidateConnections(broadcast = true) {
  connectionsCache.clear();
  clearTabData();
  window.dispatchEvent(new Event(connectionChange));
  if (broadcast) {
    try { localStorage.setItem(connectionChange, crypto.randomUUID()); } catch { /* Per-tab invalidation still works. */ }
  }
}
