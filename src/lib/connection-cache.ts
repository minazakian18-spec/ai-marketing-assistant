export type Connection = { provider: string; status: string; display_name?: string };

export function connectionCache(fetchList: (scope: string) => Promise<Connection[]>, now = Date.now) {
  let slot: { scope: string; until: number; promise: Promise<Connection[]> } | undefined;
  return {
    load(scope: string) {
      if (slot?.scope === scope && slot.until > now()) return slot.promise;
      const current = {
        scope,
        until: Infinity,
        promise: Promise.resolve().then(() => fetchList(scope)),
      };
      slot = current;
      void current.promise.then(() => {
        current.until = now() + 30_000;
      }, () => {
        if (slot === current) slot = undefined;
      });
      return current.promise;
    },
    clear() { slot = undefined; },
  };
}
