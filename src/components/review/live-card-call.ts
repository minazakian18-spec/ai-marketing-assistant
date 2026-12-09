// Fetch helper for review actions (kept apart so the API context and the card can share it).
export async function call<T>(url: string, init: RequestInit): Promise<T> {
  // Too many requests: nothing was sent yet, so wait briefly and try again.
  // One idempotency key per action, so a retry is never charged twice.
  const headers = { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() };
  let r = await fetch(url, { ...init, headers });
  for (let i = 0; i < 2 && r.status === 429; i++) {
    await new Promise((ok) => setTimeout(ok, 2500 * (i + 1)));
    r = await fetch(url, { ...init, headers });
  }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "Er ging iets mis. Probeer het opnieuw.");
  return d as T;
}
