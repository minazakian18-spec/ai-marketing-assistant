// How strongly the current session was authenticated: with or without
// two-step verification (aal1/aal2) and how long ago the person really signed
// in (amr timestamps; refreshing a session does not renew them).
//
// Only call this after auth.getUser() succeeded in the same request: that call
// validated this very access token at Supabase Auth, so its claims can be read
// here without checking the signature again. The factors come from the user
// getUser() returned, never from the cookie.

type Factor = { status?: string; factor_type?: string; id?: string };
type SessionDb = { auth: { getSession(): Promise<{ data: { session: { access_token: string } | null } }> } };
export type Assurance = { aal2: boolean; signedInAt: number | null };

export const verifiedFactors = (user: { factors?: unknown }) => (Array.isArray(user.factors) ? (user.factors as Factor[]) : []).filter((f) => f.status === "verified");

export async function sessionAssurance(db: SessionDb, userId: string): Promise<Assurance> {
  const none = { aal2: false, signedInAt: null };
  try {
    const { data } = await db.auth.getSession();
    const claims = JSON.parse(Buffer.from((data.session?.access_token || "").split(".")[1] || "", "base64url").toString("utf8")) as { sub?: string; aal?: string; amr?: { method?: string; timestamp?: number }[] };
    if (claims.sub !== userId) return none;
    const times = (Array.isArray(claims.amr) ? claims.amr : []).filter((m) => m?.method !== "token_refresh").map((m) => Number(m?.timestamp)).filter((t) => Number.isFinite(t) && t > 0);
    return { aal2: claims.aal === "aal2", signedInAt: times.length ? Math.max(...times) * 1000 : null };
  } catch {
    return none; // Unreadable: treated as the weakest session.
  }
}
