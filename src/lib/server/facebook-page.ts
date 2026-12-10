import "server-only";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { workspace, sameOrigin, limited, failure, audit, HttpError } from "./access";
import { adminClient, appUrl } from "./supabase";
import { hash, encrypt, decrypt } from "./crypto";
import { oauthStateMatches } from "../security";
import { graph, metaJson } from "./meta";

// Facebook Page for Social media ("Koppel je Facebook-pagina" on Integraties).
// The same Meta app as Instagram (META_CLIENT_ID / META_CLIENT_SECRET), its
// own Facebook Login: optionally a Facebook Login for Business configuration
// (META_FACEBOOK_CONFIG_ID, "User access token"), otherwise the classic scope
// list. Permissions: pages_show_list (which Pages), pages_manage_posts
// (publish), pages_read_engagement (read the Page and its posts; required
// together with pages_manage_posts). The customer chooses the Page; only its
// Page token is used to publish. Tokens never leave the server.
//
// Until Meta has approved the permissions in App Review (Advanced Access,
// META_FACEBOOK_PAGES_APPROVED=1), only people with a role in the Meta app can
// grant them. "Goedkeuring vereist" is shown only when a login actually came
// back without them while approval is not confirmed; never as a default.

export const PROVIDER = "facebook";
export const FACEBOOK_SCOPES = ["pages_show_list", "pages_manage_posts", "pages_read_engagement"];
const COOKIE = "mavix_oauth_facebook";
const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
const db = () => adminClient();
const ctx = (ws: string) => ws + ":" + PROVIDER;
const version = () => (/^v\d+\.\d+$/.test(process.env.META_GRAPH_VERSION || "") ? process.env.META_GRAPH_VERSION! : "v25.0");
export const facebookCallback = () => appUrl() + "/api/integrations/facebook/callback";
const back = (query: string) => new NextResponse(null, { status: 303, headers: { ...headers, Location: appUrl() + "/account/integraties?" + query } });

export const facebookConfigured = () => !!(process.env.META_CLIENT_ID && process.env.META_CLIENT_SECRET && process.env.OAUTH_ENCRYPTION_KEY);
/** Whether Meta approved the Page permissions for everyone (set after App Review). */
export const facebookApproved = () => process.env.META_FACEBOOK_PAGES_APPROVED === "1";

type Creds = { access_token: string; user_token?: string; page_id?: string; obtained_at?: number };
type Page = { id: string; name: string; access_token: string; tasks?: string[]; category?: string };
export const PAGE_TAKEN = "Deze Facebook-pagina is al gekoppeld aan een andere Mavix-werkruimte. Ontkoppel hem daar eerst.";
const SETUP = "De Facebook-koppeling wordt nog ingericht in Mavix. Probeer het later opnieuw.";

/** Database refusals that mean "the facebook provider does not exist yet" (migration not applied). */
const notMigrated = (e: { code?: string } | null) => e?.code === "23514";

export function facebookAuthorizeUrl(state: string) {
  const u = new URL("https://www.facebook.com/" + version() + "/dialog/oauth");
  const p: Record<string, string> = { client_id: process.env.META_CLIENT_ID!, redirect_uri: facebookCallback(), response_type: "code", state };
  if (process.env.META_FACEBOOK_CONFIG_ID) p.config_id = process.env.META_FACEBOOK_CONFIG_ID;
  else p.scope = FACEBOOK_SCOPES.join(",");
  u.search = new URLSearchParams(p).toString();
  return u.toString();
}

/** code -> checked long-lived user token and the permissions Meta granted. */
async function completeFacebook(code: string) {
  const appId = process.env.META_CLIENT_ID!,
    secret = process.env.META_CLIENT_SECRET!;
  const short = await metaJson(graph("/oauth/access_token?" + new URLSearchParams({ client_id: appId, client_secret: secret, redirect_uri: facebookCallback(), code })));
  if (typeof short.access_token !== "string" || !short.access_token) throw new HttpError(502, "Meta gaf geen toegang terug.");
  const info = (await metaJson(graph("/debug_token?" + new URLSearchParams({ input_token: short.access_token, access_token: appId + "|" + secret })))).data as { app_id?: string; type?: string; is_valid?: boolean; scopes?: string[]; data_access_expires_at?: number } | undefined;
  if (!info?.is_valid || String(info.app_id) !== appId) throw new HttpError(400, "De Facebook-autorisatie kon niet worden gecontroleerd. Probeer opnieuw.");
  if (info.type !== "USER") throw new HttpError(400, 'De Meta-configuratie voor Facebook gebruikt een verkeerd tokentype. Mavix heeft "User access token" nodig.');
  const granted = Array.isArray(info.scopes) ? info.scopes.map(String) : [];
  const long = await metaJson(graph("/oauth/access_token?" + new URLSearchParams({ grant_type: "fb_exchange_token", client_id: appId, client_secret: secret, fb_exchange_token: short.access_token })));
  const userToken = String(long.access_token || "");
  if (!userToken) throw new HttpError(502, "Meta gaf geen blijvende toegang terug.");
  const dataAccess = Number(info.data_access_expires_at) || 0;
  return { userToken, granted, missing: FACEBOOK_SCOPES.filter((s) => !granted.includes(s)), expiresAt: dataAccess > 0 ? new Date(dataAccess * 1000).toISOString() : null };
}

/** Pages the user may create content on (CREATE_CONTENT or MANAGE task). */
export async function listFacebookPages(userToken: string): Promise<Page[]> {
  const pages: Page[] = [];
  let url: string | undefined = graph("/me/accounts?fields=id,name,access_token,tasks,category&limit=100");
  for (let i = 0; url && i < 5; i++) {
    const d: { data?: Page[]; paging?: { next?: string } } = await metaJson(url, { headers: { Authorization: "Bearer " + userToken } });
    pages.push(...(d.data || []));
    url = d.paging?.next && d.paging.next.startsWith("https://graph.facebook.com/") ? d.paging.next : undefined;
  }
  return pages.filter((p) => /^\d{1,30}$/.test(String(p.id)) && !!p.access_token && (!p.tasks || p.tasks.includes("CREATE_CONTENT") || p.tasks.includes("MANAGE")));
}

async function row(workspaceId: string) {
  const { data, error } = await db().from("integration_connections").select("id,status,display_name,provider_account_id,encrypted_credentials,scopes,metadata,expires_at").eq("workspace_id", workspaceId).eq("provider", PROVIDER).maybeSingle();
  if (error) throw new HttpError(503, "De Facebook-koppeling kon niet worden geladen.");
  return data;
}

export type FacebookStatus = {
  configured: boolean;
  approved: boolean;
  /**
   * awaiting_meta: a login came back without the Page permissions and Meta approval is not confirmed (Goedkeuring vereist).
   * missing_permissions: approval is confirmed, but the person did not grant everything (Onvoldoende machtigingen).
   * expired: the stored access has run out (Toegang verlopen).
   */
  status: "not_configured" | "disconnected" | "awaiting_meta" | "missing_permissions" | "selection_required" | "connected" | "reconnect_required" | "expired";
  page?: { id: string; name: string };
  missing?: string[];
  /** Page behind an Instagram connection (Instagram via Facebook Login); used when no own Page is linked. */
  instagramPage?: string;
};

export async function facebookStatus(workspaceId: string): Promise<FacebookStatus> {
  const configured = facebookConfigured(),
    approved = facebookApproved();
  const { data: ig } = await db().from("integration_connections").select("status,metadata").eq("workspace_id", workspaceId).eq("provider", "instagram").maybeSingle();
  const igMeta = (ig?.metadata || {}) as { authMode?: string; pageName?: string };
  const instagramPage = ig?.status === "connected" && igMeta.authMode === "facebook" && igMeta.pageName ? String(igMeta.pageName) : undefined;
  if (!configured) return { configured, approved, status: "not_configured", instagramPage };
  const c = await row(workspaceId).catch(() => null);
  const meta = (c?.metadata || {}) as { pageId?: string; pageName?: string; missing?: string[] };
  if (c?.status === "connected" && c.provider_account_id) {
    if (c.expires_at && new Date(c.expires_at).getTime() <= Date.now()) return { configured, approved, status: "expired", page: { id: c.provider_account_id, name: c.display_name || "" }, instagramPage };
    return { configured, approved, status: "connected", page: { id: c.provider_account_id, name: c.display_name || meta.pageName || "Facebook-pagina" }, instagramPage };
  }
  if (c?.status === "selection_required") return { configured, approved, status: "selection_required", instagramPage };
  if (c?.status === "reconnect_required") return { configured, approved, status: "reconnect_required", instagramPage };
  if (c?.status === "awaiting_meta") return { configured, approved, status: approved ? "missing_permissions" : "awaiting_meta", missing: meta.missing, instagramPage };
  return { configured, approved, status: "disconnected", instagramPage };
}

/** The Page id and token to publish with: the own Facebook connection, else the Page behind Instagram. */
export async function facebookPublishTarget(workspaceId: string): Promise<{ pageId: string; token: string; source: "facebook" | "instagram"; connectionId: string } | null> {
  const c = await row(workspaceId).catch(() => null);
  if (c?.status === "connected" && c.encrypted_credentials && c.provider_account_id) {
    if (c.expires_at && new Date(c.expires_at).getTime() <= Date.now()) {
      await db().from("integration_connections").update({ status: "reconnect_required" }).eq("id", c.id);
      throw new HttpError(409, "De Facebook-koppeling is verlopen. Koppel je Facebook-pagina opnieuw.");
    }
    const creds = decrypt<Creds>(c.encrypted_credentials, ctx(workspaceId));
    if (/^\d{1,30}$/.test(c.provider_account_id)) return { pageId: c.provider_account_id, token: creds.access_token, source: "facebook", connectionId: c.id };
  }
  return null;
}

/** Whether this workspace can publish to Facebook right now (own Page, or the Page behind Instagram). */
export async function facebookCapability(workspaceId: string): Promise<{ ready: boolean; code: string; message: string; account?: string }> {
  if (process.env.FACEBOOK_PUBLISHING === "off") return { ready: false, code: "disabled", message: "Publiceren naar Facebook is tijdelijk uitgeschakeld door Mavix." };
  const st = await facebookStatus(workspaceId);
  if (st.status === "connected") return { ready: true, code: "ready", message: "Klaar om te publiceren.", account: st.page?.name };
  if (st.instagramPage) return { ready: true, code: "ready", message: "Klaar om te publiceren via de pagina van je Instagram-koppeling.", account: st.instagramPage };
  if (st.status === "awaiting_meta") return { ready: false, code: "awaiting_meta", message: "Meta heeft de machtigingen voor Facebook-pagina's nog niet aan Mavix gegeven (App Review). Je kunt Facebook-posts al voorbereiden en inplannen." };
  if (st.status === "missing_permissions") return { ready: false, code: "permission", message: "Niet alle Facebook-machtigingen zijn gegeven. Koppel je pagina opnieuw en sta alle gevraagde toegang toe." };
  if (st.status === "expired") return { ready: false, code: "reconnect", message: "De toegang tot je Facebook-pagina is verlopen. Koppel je pagina opnieuw." };
  if (st.status === "reconnect_required") return { ready: false, code: "reconnect", message: "Koppel je Facebook-pagina opnieuw." };
  if (st.status === "selection_required") return { ready: false, code: "reconnect", message: "Kies eerst welke Facebook-pagina Mavix gebruikt (Integraties)." };
  if (st.status === "not_configured") return { ready: false, code: "not_configured", message: "Facebook-koppelingen zijn in Mavix nog niet ingericht." };
  return { ready: false, code: "not_connected", message: "Koppel eerst je Facebook-pagina bij Integraties." };
}

/** Connects one Page: looked up again, live, with this workspace's own user token. */
async function selectPage(workspaceId: string, userId: string, pageId: string, auth?: { userToken: string; granted: string[]; expiresAt: string | null }) {
  let a = auth;
  if (!a) {
    const c = await row(workspaceId);
    if (!c?.encrypted_credentials || c.status !== "selection_required") throw new HttpError(409, "Koppel je Facebook-pagina opnieuw om een andere pagina te kiezen.");
    const creds = decrypt<Creds>(c.encrypted_credentials, ctx(workspaceId));
    a = { userToken: creds.user_token || creds.access_token, granted: (c.scopes || []) as string[], expiresAt: c.expires_at || null };
  }
  const page = (await listFacebookPages(a.userToken)).find((p) => p.id === pageId);
  if (!page) throw new HttpError(403, "Geen toegang tot deze Facebook-pagina.");
  const { error } = await db()
    .from("integration_connections")
    .upsert(
      {
        workspace_id: workspaceId,
        provider: PROVIDER,
        connected_user: userId,
        provider_account_id: page.id,
        display_name: page.name || "Facebook-pagina",
        status: "connected",
        encrypted_credentials: encrypt({ access_token: page.access_token, user_token: a.userToken, page_id: page.id, obtained_at: Date.now() }, ctx(workspaceId)),
        scopes: a.granted,
        expires_at: a.expiresAt,
        metadata: { pageId: page.id, pageName: page.name, category: page.category },
      },
      { onConflict: "workspace_id,provider" },
    );
  if (error?.code === "23505") throw new HttpError(409, PAGE_TAKEN);
  if (notMigrated(error)) throw new HttpError(503, SETUP);
  if (error) throw error;
  return page.name;
}

export async function handleFacebookPage(request: Request, action: string) {
  const method = request.method;
  try {
    if (method === "POST") sameOrigin(request);
    const reading = method === "GET" && action === "status";
    const auth = await workspace(reading ? undefined : ["OWNER", "ADMIN"]);
    await limited("facebook-page:" + auth.user.id, reading ? 120 : 20);
    if (action === "status" && method === "GET") return NextResponse.json(await facebookStatus(auth.workspaceId), { headers });

    if (action === "connect" && method === "POST") {
      if (!facebookConfigured()) throw new HttpError(503, "Facebook-koppeling vereist nog Meta-appconfiguratie.");
      encrypt({}, ctx(auth.workspaceId));
      const state = randomBytes(32).toString("base64url");
      const { error } = await db().from("oauth_states").insert({ token_hash: hash(state), workspace_id: auth.workspaceId, user_id: auth.user.id, provider: PROVIDER, verifier: randomBytes(16).toString("base64url"), expires_at: new Date(Date.now() + 600000).toISOString() });
      if (error) throw error;
      (await cookies()).set(COOKIE, state, { httpOnly: true, secure: appUrl().startsWith("https:"), sameSite: "lax", path: "/", maxAge: 600 });
      return NextResponse.json({ url: facebookAuthorizeUrl(state) }, { headers });
    }

    if (action === "callback" && method === "GET") {
      const url = new URL(request.url);
      const state = url.searchParams.get("state");
      const jar = await cookies();
      if (!oauthStateMatches(state, jar.get(COOKIE)?.value)) return back("error=state&provider=facebook");
      jar.delete(COOKIE);
      const { data: states, error: stateError } = await db().from("oauth_states").delete().eq("token_hash", hash(state!)).eq("workspace_id", auth.workspaceId).eq("user_id", auth.user.id).eq("provider", PROVIDER).gt("expires_at", new Date().toISOString()).select();
      if (stateError || states?.length !== 1) return back("error=state&provider=facebook");
      if (url.searchParams.get("error")) {
        const reason = url.searchParams.get("error_reason") || url.searchParams.get("error") || "";
        if (reason === "user_denied" || reason === "access_denied") return back("error=denied&provider=facebook");
        // Before App Review Meta refuses unapproved permissions for people
        // without a role in the app: that is waiting, not a failure.
        return back(facebookApproved() ? "error=meta&provider=facebook" : "pending=facebook");
      }
      const code = url.searchParams.get("code");
      if (!code || code.length > 4096) return back("error=denied&provider=facebook");
      try {
        const fb = await completeFacebook(code);
        if (fb.missing.length) {
          // Not granted (yet): remember which ones, store no token.
          const { error } = await db().from("integration_connections").upsert({ workspace_id: auth.workspaceId, provider: PROVIDER, status: "awaiting_meta", encrypted_credentials: null, provider_account_id: null, display_name: null, scopes: fb.granted, metadata: { missing: fb.missing } }, { onConflict: "workspace_id,provider" });
          if (notMigrated(error)) return back("error=setup&provider=facebook");
          console.error(JSON.stringify({ event: "facebook_permissions_missing", missing: fb.missing }));
          // Approval confirmed: the person left something unticked. Otherwise Meta has not released the permissions yet.
          return back(facebookApproved() ? "error=permission&provider=facebook" : "pending=facebook");
        }
        const pages = await listFacebookPages(fb.userToken);
        if (!pages.length) return back("error=no_pages&provider=facebook");
        if (pages.length === 1) {
          await selectPage(auth.workspaceId, auth.user.id, pages[0].id, fb);
          await audit(auth.workspaceId, auth.user.id, "integration_connected");
          return back("connected=facebook");
        }
        // Several Pages: the customer chooses on Integraties.
        const { error } = await db()
          .from("integration_connections")
          .upsert(
            {
              workspace_id: auth.workspaceId,
              provider: PROVIDER,
              connected_user: auth.user.id,
              provider_account_id: null,
              display_name: null,
              status: "selection_required",
              encrypted_credentials: encrypt({ access_token: fb.userToken, user_token: fb.userToken, obtained_at: Date.now() }, ctx(auth.workspaceId)),
              scopes: fb.granted,
              expires_at: fb.expiresAt,
              metadata: {},
            },
            { onConflict: "workspace_id,provider" },
          );
        if (notMigrated(error)) return back("error=setup&provider=facebook");
        if (error) throw error;
        await audit(auth.workspaceId, auth.user.id, "integration_authorized");
        return back("select=facebook");
      } catch (e) {
        const status = e instanceof HttpError ? e.status : 500;
        console.error(JSON.stringify({ event: "facebook_oauth_failed", status }));
        if (e instanceof HttpError && e.message === PAGE_TAKEN) return back("error=facebook_taken&provider=facebook");
        if (e instanceof HttpError && e.message === SETUP) return back("error=setup&provider=facebook");
        return back("error=failed&provider=facebook");
      }
    }

    if (action === "pages" && method === "GET") {
      const c = await row(auth.workspaceId);
      if (!c?.encrypted_credentials || c.status !== "selection_required") throw new HttpError(409, "Koppel eerst je Facebook-pagina.");
      const creds = decrypt<Creds>(c.encrypted_credentials, ctx(auth.workspaceId));
      // Never return Page tokens to the browser.
      const pages = (await listFacebookPages(creds.user_token || creds.access_token)).map((p) => ({ id: p.id, name: p.name, category: p.category || "" }));
      return NextResponse.json({ pages }, { headers });
    }

    if (action === "select" && method === "POST") {
      const { page } = z.object({ page: z.string().regex(/^\d{1,30}$/) }).parse(await request.json());
      const name = await selectPage(auth.workspaceId, auth.user.id, page);
      await audit(auth.workspaceId, auth.user.id, "integration_connected");
      return NextResponse.json({ ok: true, name }, { headers });
    }

    if (action === "disconnect" && method === "POST") {
      const { error } = await db().from("integration_connections").update({ status: "disconnected", encrypted_credentials: null, provider_account_id: null, display_name: null, scopes: [], metadata: {}, expires_at: null }).eq("workspace_id", auth.workspaceId).eq("provider", PROVIDER);
      if (error) throw error;
      await audit(auth.workspaceId, auth.user.id, "integration_disconnected");
      return NextResponse.json({ ok: true }, { headers });
    }
    throw new HttpError(404, "Niet gevonden.");
  } catch (e) {
    if (e instanceof z.ZodError) return failure(new HttpError(400, "Kies een geldige Facebook-pagina."));
    if (action === "callback") return back("error=failed&provider=facebook");
    return failure(e);
  }
}
