import type { IntegrationIssue } from "./integration-status";

export type Connection = { provider: string; status: string; issue?: IntegrationIssue | null; display_name?: string };

export function connectionCache(fetchList: (scope: string) => Promise<Connection[]>, now = Date.now) {
  let slot: { scope: string; until: number; promise: Promise<Connection[]>} | undefined;
  /** The last list, also when it is asked again. */
  let last: { scope: string; list: Connection[] } | undefined;
  return {
    load(scope: string) {
      if (slot?.scope === scope && slot.until > now()) return slot.promise;
      const current = {
        scope,
        until: Infinity,
        promise: Promise.resolve().then(() => fetchList(scope)),
      };
      slot = current;
      void current.promise.then((list) => {
        if (slot === current) last = { scope, list };
        current.until = now() + 30_000;
      }, () => {
        if (slot === current) slot = undefined;
      });
      return current.promise;
    },
    /** What was known last, to show while asking again. */
    known(scope: string) { return last?.scope === scope ? last.list : undefined; },
    clear() { slot = last = undefined; },
  };
}
