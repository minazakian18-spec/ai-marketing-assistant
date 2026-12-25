import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Who is signed in, for opening a page. The session token is checked here with
 * the public keys of the project, without a round trip to Supabase. When that
 * is not possible (keys unreadable, or the token does not match them) Supabase
 * decides. The proxy and the app layout must both use this: if one says yes
 * and the other no, the browser keeps jumping between login and dashboard.
 * Not for customer data: APIs ask Supabase every time (lib/server/access.ts).
 */
export async function sessionUser(db: { auth: Pick<SupabaseClient["auth"], "getClaims" | "getUser"> }): Promise<string | undefined> {
  const { data, error } = await db.auth.getClaims().catch(() => ({ data: null, error: true }));
  if (data?.claims.sub) return data.claims.sub;
  return error ? (await db.auth.getUser()).data.user?.id : undefined;
}
